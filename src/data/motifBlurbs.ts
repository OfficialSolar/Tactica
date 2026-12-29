import { Puzzle } from '../types/chess';

const FAMILY_BLURBS: Record<string, string> = {
  greedy_capture: 'Grabbing an unprotected-looking pawn or piece often walks straight into a pin, fork, or trap.',
  weak_diagonal: 'Pushing f- or g-pawns recklessly exposes the king along the open diagonal.',
  wrong_recapture: 'Recapturing with the wrong piece can abandon a critical defender or leave the back rank vulnerable.',
  opening_trap: 'Natural-looking symmetry or premature raids in the opening can be punished immediately with tempo.',
  endgame_blunder: 'In quiet endgames, one misplaced king or rook step decides the square of the pawn or walks into a skewer.',
  zwischenzug: 'Pause before recapturing — an in-between check or stronger threat often flips the exchange.',
  desperado: 'When a piece is doomed anyway, make it capture the highest-value target before leaving the board.',
  xray: 'Sliding pieces attack right through an intervening defender — look past the first piece on the line.',
  cross_pin: 'When pins intersect, pinning the opponent’s pinning piece removes their counterplay.',
  interference: 'Dropping a piece on the intersection of two defenders cuts off whichever line recaptures.',
  defensive_resource: 'When the opponent threatens mate or a decisive win, look for the single forcing counter-resource.',
  quiet: 'Not every winning move is a check or capture — a calm threat that removes escapes or doubles threats can be unstoppable.',
  decoy_fork: 'Sacrificing to lure a king or queen onto a bad square sets up a decisive fork or skewer.',
  deflection: 'Force the overloaded defender away from its key square or piece.',
  overload: 'One defender cannot guard two separate targets at once — attack or remove it to overload its duties.',
  clearance: 'Clear your own piece off a key line or square with tempo so a stronger attacker can step in.',
  discovered: 'Moving the front piece unleashes a hidden attack from behind while creating a second threat.',
  fork: 'One piece hits two valuable targets at the same time so only one can be saved.',
  skewer: 'Attack the more valuable piece first so it is forced to move aside and expose what sits behind it.',
  pin: 'Keep attacking the pinned piece — it cannot legally step away without exposing a bigger target.',
  trapped: 'Take away the last escape square to win a piece that ran out of room.',
  breakthrough: 'A well-timed pawn sacrifice breaks open a locked pawn chain and creates an unstoppable passer.',
  endgame_promo: 'Push accurately or seize the opposition to escort your pawn to promotion.',
  underpromo: 'Underpromoting avoids stalemate or delivers an immediate fork/mate that a queen would miss.',
  underpromo_fork: 'Promoting to a knight checks the king and forks a high-value piece on the spot.',
  draw_save: 'When down material or under attack, force stalemate or perpetual check to save the half point.',
  backrank: 'A king boxed in behind its own pawns is fatally vulnerable along the back rank.',
  smothered: 'A king surrounded by its own pieces has no escape squares from a knight check.',
  arabian: 'Rook and knight team up in the corner, with the knight guarding the mating rook.',
  anastasia: 'The knight seals the escape squares while a rook swings to the edge file for mate.',
  boden: 'Two crisscrossing bishops slice off every flight square of the enemy king.',
  opera: 'A bishop shields the back-rank rook mate while the queen deflects the last defender.',
  corridor: 'Heavy pieces dominate the open file to trap the king along the edge.',
  hook: 'The knight shields the rook and blocks escape while a pawn reinforces the knight.',
  pillsbury: 'The bishop cuts off escape along the long diagonal while the rook delivers mate on the g-file.',
  greek_gift: 'The classic bishop sacrifice on h7/h2 pulls the king into a decisive queen-and-knight attack.',
  double_check: 'Against two simultaneous checks, the king must move — no capture or block is legal.',
  hanging: 'Always scan for loose, undefended pieces before committing to a slower plan.',
  rook_net: 'Rooks cut off ranks and files systematically to close the mating net.',
  queen_mate: 'Supported closely by another piece, the queen takes away every square around the king.',
  mate1: 'Spot the single forcing check that leaves the enemy king with zero legal replies.',
};

const LABEL_BLURBS: Array<[RegExp, string]> = [
  [/greedy capture|poisoned/i, FAMILY_BLURBS.greedy_capture],
  [/weak diagonal/i, FAMILY_BLURBS.weak_diagonal],
  [/opening trap/i, FAMILY_BLURBS.opening_trap],
  [/zwischenzug/i, FAMILY_BLURBS.zwischenzug],
  [/desperado/i, FAMILY_BLURBS.desperado],
  [/x-ray|xray/i, FAMILY_BLURBS.xray],
  [/cross-pin|cross pin/i, FAMILY_BLURBS.cross_pin],
  [/interference/i, FAMILY_BLURBS.interference],
  [/defensive resource/i, FAMILY_BLURBS.defensive_resource],
  [/quiet/i, FAMILY_BLURBS.quiet],
  [/decoy/i, FAMILY_BLURBS.decoy_fork],
  [/deflection/i, FAMILY_BLURBS.deflection],
  [/overload|removing/i, FAMILY_BLURBS.overload],
  [/clearance/i, FAMILY_BLURBS.clearance],
  [/discovered/i, FAMILY_BLURBS.discovered],
  [/fork/i, FAMILY_BLURBS.fork],
  [/skewer/i, FAMILY_BLURBS.skewer],
  [/pin/i, FAMILY_BLURBS.pin],
  [/trapped/i, FAMILY_BLURBS.trapped],
  [/breakthrough/i, FAMILY_BLURBS.breakthrough],
  [/underpromo.*fork/i, FAMILY_BLURBS.underpromo_fork],
  [/underpromo/i, FAMILY_BLURBS.underpromo],
  [/stalemate|perpetual|draw|defensive save/i, FAMILY_BLURBS.draw_save],
  [/back-rank|back rank/i, FAMILY_BLURBS.backrank],
  [/smothered/i, FAMILY_BLURBS.smothered],
  [/anastasia/i, FAMILY_BLURBS.anastasia],
  [/arabian/i, FAMILY_BLURBS.arabian],
  [/boden/i, FAMILY_BLURBS.boden],
  [/opera|corridor/i, FAMILY_BLURBS.corridor],
  [/hook/i, FAMILY_BLURBS.hook],
  [/pillsbury/i, FAMILY_BLURBS.pillsbury],
  [/greek gift/i, FAMILY_BLURBS.greek_gift],
  [/double check/i, FAMILY_BLURBS.double_check],
  [/promotion/i, FAMILY_BLURBS.endgame_promo],
];

/**
 * Returns a concise post-solve coaching blurb for the solved puzzle (never shown during hints).
 * When an opponent blunder setup move was played, prefixes it with e.g. "After ...Qxe4??, ".
 */
export function getPostSolveCoachingBlurb(puzzle: Puzzle): string | null {
  let core: string | null = null;

  const key = puzzle.motifKey.toLowerCase();
  for (const [family, blurb] of Object.entries(FAMILY_BLURBS)) {
    if (key.includes(family)) {
      core = blurb;
      break;
    }
  }

  if (!core) {
    for (const [regex, blurb] of LABEL_BLURBS) {
      if (regex.test(puzzle.motif)) {
        core = blurb;
        break;
      }
    }
  }

  if (!core) {
    if (puzzle.goal === 'draw-save') core = FAMILY_BLURBS.draw_save;
    else if (puzzle.metrics.isMate) core = 'Forcing geometry sealed off the enemy king’s last escape.';
    else if (puzzle.metrics.firstMoveIsSacrifice) core = 'A well-calculated sacrifice disrupted the opponent’s defense.';
    else if (puzzle.metrics.firstMoveIsQuiet) core = FAMILY_BLURBS.quiet;
    else return null;
  }

  if (puzzle.setupMove?.san && puzzle.source === 'synthesizer' && key.startsWith('blunder_')) {
    const oppPrefix = puzzle.turn === 'w' ? '...' : '';
    const lowerCore = core.charAt(0).toLowerCase() + core.slice(1);
    return `After ${oppPrefix}${puzzle.setupMove.san}??, ${lowerCore}`;
  }

  return core;
}
