import { OpeningLineLesson } from '../../types/learn';

export const OPENING_LESSONS: OpeningLineLesson[] = [
  {
    id: 'op-italian-white',
    openingName: 'Italian Game',
    variationName: 'Giuoco Piano Mainline',
    side: 'w',
    difficulty: 'easy',
    summary: 'Rapid development aimed directly at f7 with a strong central d4/c3 blueprint.',
    moves: [
      {
        san: 'e4',
        note: 'Claim central space immediately and open diagonals for both queen and light-squared bishop.',
        squareHighlights: [
          { square: 'd5', color: 'emerald' },
          { square: 'f5', color: 'emerald' },
        ],
      },
      {
        san: 'e5',
        note: 'Black mirrors your central claim, staking space on d4 and f4.',
      },
      {
        san: 'Nf3',
        note: 'Develop with tempo by attacking the undefended e5 pawn.',
        arrows: [{ from: 'f3', to: 'e5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Nc6',
        note: 'Black develops the knight naturally while defending e5.',
      },
      {
        san: 'Bc4',
        note: 'Aim directly at Black’s weakest starting square: f7, defended only by the king.',
        arrows: [{ from: 'c4', to: 'f7', color: 'emerald' }],
        squareHighlights: [{ square: 'f7', color: 'rose' }],
      },
      {
        san: 'Bc5',
        note: 'Black develops actively on the same diagonal, targeting f2.',
      },
      {
        san: 'c3',
        note: 'Prepare the central pawn break d4 and give the bishop a retreat on b3.',
        arrows: [{ from: 'd2', to: 'd4', color: 'sky', opacity: 0.8 }],
      },
      {
        san: 'Nf6',
        note: 'Black develops and puts immediate pressure on your e4 pawn.',
      },
      {
        san: 'd3',
        note: 'Solidly reinforce e4 while keeping flexible castling and queenside maneuvering plans.',
      },
    ],
  },
  {
    id: 'op-ruy-lopez-white',
    openingName: 'Ruy Lopez',
    variationName: 'Morphy Defense',
    side: 'w',
    difficulty: 'medium',
    summary: 'Classical central struggle putting relentless long-term pressure on Black’s e5 defender.',
    moves: [
      {
        san: 'e4',
        note: 'Stake out the center and free your bishop and queen.',
      },
      {
        san: 'e5',
        note: 'Black takes equal central space.',
      },
      {
        san: 'Nf3',
        note: 'Develop actively and attack e5.',
      },
      {
        san: 'Nc6',
        note: 'Black guards the e5 pawn with natural development.',
      },
      {
        san: 'Bb5',
        note: 'The hallmark Spanish move: pressure the defender of e5 and prepare rapid castling.',
        arrows: [
          { from: 'b5', to: 'c6', color: 'emerald' },
          { from: 'c6', to: 'e5', color: 'amber', opacity: 0.65 },
        ],
      },
      {
        san: 'a6',
        note: 'Black questions the bishop immediately.',
      },
      {
        san: 'Ba4',
        note: 'Retreat while maintaining the long diagonal pressure.',
      },
      {
        san: 'Nf6',
        note: 'Black counter-attacks e4.',
      },
      {
        san: 'O-O',
        note: 'Prioritize king safety and prepare Re1 to fortify e4 and line up against the Black king.',
        squareHighlights: [{ square: 'g1', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-london-white',
    openingName: 'London System',
    variationName: 'Classical Pyramid',
    side: 'w',
    difficulty: 'easy',
    summary: 'Rock-solid, repeatable triangle structure with an early dark-squared bishop development.',
    moves: [
      {
        san: 'd4',
        note: 'Control e5 and open the diagonal for the dark-squared bishop.',
      },
      {
        san: 'd5',
        note: 'Black fights equally for the center.',
      },
      {
        san: 'Bf4',
        note: 'Deploy the c1 bishop outside the pawn chain before closing with e3.',
        arrows: [{ from: 'f4', to: 'c7', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'Nf6',
        note: 'Black develops smoothly while keeping e4 in check.',
      },
      {
        san: 'e3',
        note: 'Lock in the dark-squared bishop and open the path for Bf1.',
      },
      {
        san: 'c5',
        note: 'Black challenges your d4 anchor immediately.',
      },
      {
        san: 'c3',
        note: 'Complete the famous London pawn pyramid (c3–d4–e3) so d4 stays rock solid.',
        squareHighlights: [
          { square: 'c3', color: 'emerald' },
          { square: 'd4', color: 'emerald' },
          { square: 'e3', color: 'emerald' },
        ],
      },
      {
        san: 'Nc6',
        note: 'Black develops and keeps pressure on d4.',
      },
      {
        san: 'Nd2',
        note: 'Flexible knight development supporting e4 and defending f3.',
      },
    ],
  },
  {
    id: 'op-queens-gambit-white',
    openingName: "Queen's Gambit",
    variationName: 'QGD Mainline',
    side: 'w',
    difficulty: 'medium',
    summary: 'Offer a wing pawn to deflect Black’s center and fight for total central domination.',
    moves: [
      {
        san: 'd4',
        note: 'Occupy the center with a protected pawn.',
      },
      {
        san: 'd5',
        note: 'Black matches your d4 claim.',
      },
      {
        san: 'c4',
        note: 'Challenge Black’s d5 pawn from the flank to seize central space.',
        arrows: [{ from: 'c4', to: 'd5', color: 'emerald' }],
      },
      {
        san: 'e6',
        note: 'Black declines the gambit, keeping a sturdy central bastion.',
      },
      {
        san: 'Nc3',
        note: 'Add pressure to d5 and prepare e4 if allowed.',
      },
      {
        san: 'Nf6',
        note: 'Black defends d5 while developing the kingside.',
      },
      {
        san: 'Bg5',
        note: 'Pin the knight against the queen to weaken Black’s hold on d5.',
        arrows: [{ from: 'g5', to: 'd8', color: 'amber', opacity: 0.7 }],
      },
      {
        san: 'Be7',
        note: 'Black unpins peacefully and readies castling.',
      },
      {
        san: 'e3',
        note: 'Solidify d4 and open the diagonal for your light-squared bishop.',
      },
    ],
  },
  {
    id: 'op-sicilian-black',
    openingName: 'Sicilian Defense',
    variationName: 'Dragon Setup',
    side: 'b',
    difficulty: 'hard',
    summary: 'Dynamic asymmetrical counter-attack against 1.e4 with a fianchettoed powerhouse on g7.',
    moves: [
      {
        san: 'e4',
        note: 'White takes central space.',
      },
      {
        san: 'c5',
        note: 'Fight for the d4 square asymmetrically — you are ready to trade a flank pawn for a center pawn.',
        squareHighlights: [{ square: 'd4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White prepares the central break d4.',
      },
      {
        san: 'd6',
        note: 'Control e5 and keep your pawn structure compact and flexible.',
      },
      {
        san: 'd4',
        note: 'White opens the center.',
      },
      {
        san: 'cxd4',
        note: 'Trade a flank pawn to gain the semi-open c-file for your rook later.',
        arrows: [{ from: 'c8', to: 'c1', color: 'sky', opacity: 0.5 }],
      },
      {
        san: 'Nxd4',
        note: 'White centralizes the knight.',
      },
      {
        san: 'Nf6',
        note: 'Attack e4 immediately with development.',
      },
      {
        san: 'Nc3',
        note: 'White defends e4.',
      },
      {
        san: 'g6',
        note: 'Launch the Dragon fianchetto to unleash the g7 bishop straight down the h8–a1 diagonal.',
        arrows: [{ from: 'g7', to: 'a1', color: 'emerald', opacity: 0.75 }],
      },
    ],
  },
  {
    id: 'op-french-black',
    openingName: 'French Defense',
    variationName: 'Advance Counter-Strike',
    side: 'b',
    difficulty: 'medium',
    summary: 'Solid pawn chain built to systematically undermine White’s central d4 pawn.',
    moves: [
      {
        san: 'e4',
        note: 'White stakes the center.',
      },
      {
        san: 'e6',
        note: 'Prepare d5 supported by a pawn so you avoid early tactics on f7.',
      },
      {
        san: 'd4',
        note: 'White builds the full pawn center.',
      },
      {
        san: 'd5',
        note: 'Challenge e4 directly and claim your share of central ground.',
      },
      {
        san: 'e5',
        note: 'White gains space, locking the center into a strategic battle.',
      },
      {
        san: 'c5',
        note: 'The core French break! Strike immediately at the base of White’s pawn chain on d4.',
        arrows: [{ from: 'c5', to: 'd4', color: 'emerald' }],
      },
      {
        san: 'c3',
        note: 'White reinforces the base of the chain.',
      },
      {
        san: 'Nc6',
        note: 'Pile another attacker onto d4.',
      },
      {
        san: 'Nf3',
        note: 'White adds a defender to d4.',
      },
      {
        san: 'Qb6',
        note: 'Classic French triple pressure on d4 while eyeing b2.',
        arrows: [
          { from: 'b6', to: 'd4', color: 'emerald' },
          { from: 'b6', to: 'b2', color: 'amber', opacity: 0.65 },
        ],
      },
    ],
  },
  {
    id: 'op-caro-kann-black',
    openingName: 'Caro-Kann Defense',
    variationName: 'Advance Solid Line',
    side: 'b',
    difficulty: 'easy',
    summary: 'Ultra-reliable response to 1.e4 that frees the light-squared bishop before playing e6.',
    moves: [
      {
        san: 'e4',
        note: 'White opens the king pawn.',
      },
      {
        san: 'c6',
        note: 'Prepare d5 with pawn support while keeping the c8–h3 diagonal open for your bishop.',
      },
      {
        san: 'd4',
        note: 'White claims the center.',
      },
      {
        san: 'd5',
        note: 'Strike at e4 with a solid pawn backbone.',
      },
      {
        san: 'e5',
        note: 'White grabs kingside space.',
      },
      {
        san: 'Bf5',
        note: 'The big advantage over the French: develop your light-squared bishop outside the pawn chain first!',
        squareHighlights: [{ square: 'f5', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White develops naturally.',
      },
      {
        san: 'e6',
        note: 'Create an ironclad pawn chain (e6–d5–c6) with every minor piece smoothly placed.',
      },
    ],
  },
  {
    id: 'op-kid-black',
    openingName: "King's Indian Defense",
    variationName: 'Classical Counterattack',
    side: 'b',
    difficulty: 'hard',
    summary: 'Invite White’s broad center, castle swiftly, then blow it apart with …e5 and kingside play.',
    moves: [
      {
        san: 'd4',
        note: 'White occupies the center.',
      },
      {
        san: 'Nf6',
        note: 'Develop flexibly and keep control over e4.',
      },
      {
        san: 'c4',
        note: 'White grabs queenside space.',
      },
      {
        san: 'g6',
        note: 'Prepare to fianchetto the king bishop to g7.',
      },
      {
        san: 'Nc3',
        note: 'White develops and prepares e4.',
      },
      {
        san: 'Bg7',
        note: 'Complete the fianchetto targeting d4 and the long dark diagonal.',
        arrows: [{ from: 'g7', to: 'd4', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'e4',
        note: 'White constructs the intimidating three-pawn center.',
      },
      {
        san: 'd6',
        note: 'Prevent e5 and prepare your counter-strike with …e5 or …c5.',
      },
      {
        san: 'Nf3',
        note: 'White continues classical development.',
      },
      {
        san: 'O-O',
        note: 'Tuck your king away early so your counterattack launches from a position of strength.',
        squareHighlights: [{ square: 'g8', color: 'emerald' }],
      },
      {
        san: 'Be2',
        note: 'White prepares to castle too.',
      },
      {
        san: 'e5',
        note: 'The signature King’s Indian blow — challenge the center immediately!',
        arrows: [{ from: 'e5', to: 'd4', color: 'emerald' }],
      },
    ],
  },
];
