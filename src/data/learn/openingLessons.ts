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
        note: 'Launch the Dragon fianchetto to prepare …Bg7 and fire straight down the h8–a1 diagonal.',
        arrows: [{ from: 'f8', to: 'g7', color: 'emerald', opacity: 0.75 }],
        squareHighlights: [{ square: 'g7', color: 'sky' }],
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
  {
    id: 'op-scotch-white',
    openingName: 'Scotch Game',
    variationName: 'Classical Center Break',
    side: 'w',
    difficulty: 'easy',
    summary: 'Open the center on move three to seize space, activate pieces quickly, and plant a strong knight on d4.',
    moves: [
      {
        san: 'e4',
        note: 'Claim central space immediately and open diagonals for your queen and light-squared bishop.',
        squareHighlights: [
          { square: 'd5', color: 'emerald' },
          { square: 'f5', color: 'emerald' },
        ],
      },
      {
        san: 'e5',
        note: 'Black mirrors your central stake.',
      },
      {
        san: 'Nf3',
        note: 'Develop actively with tempo by attacking the undefended e5 pawn.',
        arrows: [{ from: 'f3', to: 'e5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Nc6',
        note: 'Black defends e5 while developing the queenside knight.',
      },
      {
        san: 'd4',
        note: 'The Scotch break! Challenge e5 right away to crack open the center before Black finishes developing.',
        arrows: [{ from: 'd4', to: 'e5', color: 'emerald' }],
      },
      {
        san: 'exd4',
        note: 'Black relieves the central tension by capturing your d4 pawn.',
      },
      {
        san: 'Nxd4',
        note: 'Recapture centrally with a dominant knight radiating power across the whole board.',
        squareHighlights: [{ square: 'd4', color: 'emerald' }],
      },
      {
        san: 'Bc5',
        note: 'Black develops actively and targets your centralized knight on d4.',
        arrows: [{ from: 'c5', to: 'd4', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Be3',
        note: 'Develop the dark-squared bishop to reinforce d4 and line up against Black’s bishop on c5.',
        arrows: [{ from: 'e3', to: 'c5', color: 'sky', opacity: 0.75 }],
      },
      {
        san: 'Qf6',
        note: 'Black adds a third attacker to your d4 knight, creating concrete pressure.',
        arrows: [{ from: 'f6', to: 'd4', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'c3',
        note: 'Cement your d4 knight with sturdy pawn support, neutralizing Black’s early pressure.',
        arrows: [{ from: 'c3', to: 'd4', color: 'emerald' }],
        squareHighlights: [{ square: 'd4', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-vienna-white',
    openingName: 'Vienna Game',
    variationName: 'Vienna Gambit',
    side: 'w',
    difficulty: 'medium',
    summary: 'Develop Nc3 first to keep the f-pawn free, then launch an aggressive f4 gambit for rapid kingside play.',
    moves: [
      {
        san: 'e4',
        note: 'Take central space and open diagonals for your queen and bishop.',
      },
      {
        san: 'e5',
        note: 'Black meets your central claim head-on.',
      },
      {
        san: 'Nc3',
        note: 'Guard e4 solidly while leaving the f-pawn unblocked for the ambitious f4 thrust.',
        arrows: [{ from: 'f2', to: 'f4', color: 'sky', opacity: 0.75 }],
      },
      {
        san: 'Nf6',
        note: 'Black develops the kingside knight and pressures e4.',
      },
      {
        san: 'f4',
        note: 'Launch the Vienna Gambit! Challenge e5 immediately and prepare to blast open the f-file.',
        arrows: [{ from: 'f4', to: 'e5', color: 'emerald' }],
      },
      {
        san: 'd5',
        note: 'The sharpest response: Black counter-strikes in the center instead of accepting passively.',
      },
      {
        san: 'fxe5',
        note: 'Capture the e5 pawn with tempo, chasing Black’s knight off f6.',
        arrows: [{ from: 'e5', to: 'f6', color: 'emerald' }],
      },
      {
        san: 'Nxe4',
        note: 'Black hops into the center, removing your e4 pawn and eyeing c3 and f2.',
        arrows: [{ from: 'e4', to: 'c3', color: 'amber', opacity: 0.65 }],
      },
      {
        san: 'Nf3',
        note: 'Develop smoothly to reinforce your e5 space-gaining pawn and clear the way for kingside castling.',
        arrows: [{ from: 'f3', to: 'e5', color: 'emerald', opacity: 0.75 }],
      },
    ],
  },
  {
    id: 'op-english-white',
    openingName: 'English Opening',
    variationName: 'Four Knights Setup',
    side: 'w',
    difficulty: 'medium',
    summary: 'Control d5 from the flank like a Sicilian in reverse, pairing a g2 fianchetto with harmonious knight play.',
    moves: [
      {
        san: 'c4',
        note: 'Claim the d5 square from the wing — inviting a reversed Sicilian battle on your own terms.',
        squareHighlights: [{ square: 'd5', color: 'emerald' }],
      },
      {
        san: 'e5',
        note: 'Black takes the center boldly, seizing space on d4 and f4.',
      },
      {
        san: 'Nc3',
        note: 'Add a second piece to the battle for d5 and keep flexible pawn options.',
      },
      {
        san: 'Nf6',
        note: 'Black develops the kingside knight naturally.',
      },
      {
        san: 'Nf3',
        note: 'Develop actively while putting immediate pressure on e5.',
        arrows: [{ from: 'f3', to: 'e5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Nc6',
        note: 'Black guards e5, completing the symmetrical Four Knights formation.',
      },
      {
        san: 'g3',
        note: 'Prepare to fianchetto the light-squared bishop onto g2 to dominate the long diagonal.',
        squareHighlights: [{ square: 'g2', color: 'sky' }],
      },
      {
        san: 'd5',
        note: 'Black breaks open the center before White finishes castling.',
      },
      {
        san: 'cxd5',
        note: 'Trade a flank pawn for Black’s central pawn, opening the c-file for long-term queenside play.',
        squareHighlights: [{ square: 'd5', color: 'emerald' }],
      },
      {
        san: 'Nxd5',
        note: 'Black centralizes the knight strongly on d5.',
      },
      {
        san: 'Bg2',
        note: 'Complete the fianchetto! Your bishop eyes d5 along the h1–a8 diagonal, setting up discovered tactics when Nf3 moves.',
        arrows: [{ from: 'g2', to: 'd5', color: 'emerald', opacity: 0.75 }],
      },
    ],
  },
  {
    id: 'op-scandinavian-black',
    openingName: 'Scandinavian Defense',
    variationName: 'Main Line Qa5',
    side: 'b',
    difficulty: 'easy',
    summary: 'Challenge 1.e4 immediately with …d5, sidestep the queen safely to a5, and build an ultra-solid setup.',
    moves: [
      {
        san: 'e4',
        note: 'White stakes the center with the king pawn.',
      },
      {
        san: 'd5',
        note: 'Challenge e4 on the very first move — force White to resolve the tension immediately.',
        arrows: [{ from: 'd5', to: 'e4', color: 'emerald' }],
      },
      {
        san: 'exd5',
        note: 'White captures the central pawn.',
      },
      {
        san: 'Qxd5',
        note: 'Recapture boldly in the center, planning to tuck the queen away if attacked.',
      },
      {
        san: 'Nc3',
        note: 'White develops with tempo against your queen.',
        arrows: [{ from: 'c3', to: 'd5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Qa5',
        note: 'The classic main-line retreat: keep your queen active and eyeing White’s c3 knight along the a5–e1 diagonal.',
        arrows: [{ from: 'a5', to: 'c3', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'd4',
        note: 'White grabs extra central space and frees the dark-squared bishop.',
      },
      {
        san: 'Nf6',
        note: 'Develop naturally while clamping down on e4 and d5.',
        squareHighlights: [{ square: 'e4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White develops the kingside knight and guards d4.',
      },
      {
        san: 'c6',
        note: 'Cover b5 and d5 while opening the c7 square so your queen can retreat safely along a5–c7.',
        arrows: [{ from: 'a5', to: 'c7', color: 'sky', opacity: 0.65 }],
        squareHighlights: [{ square: 'd5', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-slav-black',
    openingName: 'Slav Defense',
    variationName: 'Main Line Bf5',
    side: 'b',
    difficulty: 'medium',
    summary: 'Fortify d5 with …c6, free the light-squared bishop to f5 first, then lock in an ironclad pawn structure.',
    moves: [
      {
        san: 'd4',
        note: 'White claims central space with the queen pawn.',
      },
      {
        san: 'd5',
        note: 'Stake an equal foothold in the center.',
      },
      {
        san: 'c4',
        note: 'White offers the Queen’s Gambit to undermine your d5 pawn.',
      },
      {
        san: 'c6',
        note: 'The Slav anchor: reinforce d5 with a pawn while keeping the c8–f5 diagonal clear for your bishop.',
        arrows: [{ from: 'c8', to: 'f5', color: 'sky', opacity: 0.65 }],
        squareHighlights: [{ square: 'd5', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White develops toward the center and keeps e5 under control.',
      },
      {
        san: 'Nf6',
        note: 'Develop harmoniously while watching both d5 and e4.',
      },
      {
        san: 'Nc3',
        note: 'White piles another attacker onto d5.',
      },
      {
        san: 'dxc4',
        note: 'Capture the gambit pawn to gain space on the queenside and open diagonals for your pieces.',
      },
      {
        san: 'a4',
        note: 'White clamps down on b5 to stop you from holding the extra c4 pawn permanently.',
        arrows: [{ from: 'a4', to: 'b5', color: 'amber', opacity: 0.65 }],
      },
      {
        san: 'Bf5',
        note: 'The hallmark of the Slav: deploy your light-squared bishop outside the chain to clamp down on e4 along the open f5–b1 diagonal.',
        arrows: [{ from: 'f5', to: 'b1', color: 'emerald', opacity: 0.75 }],
        squareHighlights: [{ square: 'e4', color: 'sky' }],
      },
      {
        san: 'e3',
        note: 'White opens the diagonal for the f1 bishop to win back the c4 pawn.',
      },
      {
        san: 'e6',
        note: 'Complete a rock-solid pawn chain (e6–c6) now that your c8 bishop is already actively placed.',
        squareHighlights: [
          { square: 'c6', color: 'emerald' },
          { square: 'e6', color: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'op-nimzo-indian-black',
    openingName: 'Nimzo-Indian Defense',
    variationName: 'Rubinstein Setup',
    side: 'b',
    difficulty: 'hard',
    summary: 'Pin White’s c3 knight to seize control of e4 through piece pressure, then strike back with …d5 and …c5.',
    moves: [
      {
        san: 'd4',
        note: 'White occupies the center with the queen pawn.',
      },
      {
        san: 'Nf6',
        note: 'Develop flexibly and stop White from playing e4 right away.',
        squareHighlights: [{ square: 'e4', color: 'emerald' }],
      },
      {
        san: 'c4',
        note: 'White grabs queenside space and eyes d5.',
      },
      {
        san: 'e6',
        note: 'Open the dark-squared bishop diagonal while keeping both …Bb4 and …d5 ready.',
      },
      {
        san: 'Nc3',
        note: 'White develops naturally and prepares to push e4.',
      },
      {
        san: 'Bb4',
        note: 'The Nimzo-Indian pin! Neutralize the c3 knight to deny White easy control over the e4 square.',
        arrows: [{ from: 'b4', to: 'e1', color: 'emerald' }],
        squareHighlights: [
          { square: 'c3', color: 'rose' },
          { square: 'e4', color: 'sky' },
        ],
      },
      {
        san: 'e3',
        note: 'The solid Rubinstein response: reinforce d4 and prepare Bd3 without rushing.',
      },
      {
        san: 'O-O',
        note: 'Castle swiftly to safeguard your king and keep every central option open.',
        squareHighlights: [{ square: 'g8', color: 'emerald' }],
      },
      {
        san: 'Bd3',
        note: 'White aims the light-squared bishop toward the kingside and clears the back rank.',
      },
      {
        san: 'd5',
        note: 'Contest the center immediately, pressuring c4 and reinforcing your grip on e4.',
        arrows: [{ from: 'd5', to: 'c4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White continues classical development and adds support to d4.',
      },
      {
        san: 'c5',
        note: 'Challenge White’s d4 pawn from the other flank to maximize piece activity and central tension.',
        arrows: [{ from: 'c5', to: 'd4', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-four-knights-white',
    openingName: 'Four Knights Game',
    variationName: 'Spanish Variation',
    side: 'w',
    difficulty: 'easy',
    summary: 'Classical symmetrical development bringing all four knights out before contesting the center with Bb5 and O-O.',
    moves: [
      {
        san: 'e4',
        note: 'Occupy the center and open lines for your queen and light-squared bishop.',
        squareHighlights: [
          { square: 'd5', color: 'emerald' },
          { square: 'f5', color: 'emerald' },
        ],
      },
      {
        san: 'e5',
        note: 'Black claims an equal foothold in the center.',
      },
      {
        san: 'Nf3',
        note: 'Develop with tempo against Black’s e5 pawn.',
        arrows: [{ from: 'f3', to: 'e5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Nc6',
        note: 'Black guards e5 with harmonious queenside development.',
      },
      {
        san: 'Nc3',
        note: 'Develop your second knight toward the center while solidly defending e4.',
      },
      {
        san: 'Nf6',
        note: 'Black completes the Four Knights formation and pressures e4.',
        arrows: [{ from: 'f6', to: 'e4', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Bb5',
        note: 'The Spanish Four Knights: pin or pressure the c6 defender of e5 and clear the way to castle.',
        arrows: [
          { from: 'b5', to: 'c6', color: 'emerald' },
          { from: 'c6', to: 'e5', color: 'amber', opacity: 0.65 },
        ],
      },
      {
        san: 'Bb4',
        note: 'Black mirrors your bishop pin, keeping the game dynamically balanced.',
        arrows: [{ from: 'b4', to: 'c3', color: 'amber', opacity: 0.7 }],
      },
      {
        san: 'O-O',
        note: 'Secure your king early and prepare Re1 or Nd5 to create practical pressure.',
        squareHighlights: [{ square: 'g1', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-kings-gambit-white',
    openingName: "King's Gambit",
    variationName: 'Modern Abbazia',
    side: 'w',
    difficulty: 'hard',
    summary: 'Offer the f-pawn on move two to deflect Black’s center, open the f-file, and seize a rapid attacking lead.',
    moves: [
      {
        san: 'e4',
        note: 'Take central space and open diagonals for quick kingside development.',
      },
      {
        san: 'e5',
        note: 'Black meets your central claim directly.',
      },
      {
        san: 'f4',
        note: 'The romantic King’s Gambit! Offer a wing pawn to lure Black’s e5 pawn away from the center.',
        arrows: [{ from: 'f4', to: 'e5', color: 'emerald' }],
      },
      {
        san: 'exf4',
        note: 'Black accepts the gambit, opening the f-file toward Black’s own f7 square.',
      },
      {
        san: 'Nf3',
        note: 'Stop the …Qh4+ check immediately while accelerating kingside development.',
        squareHighlights: [{ square: 'h4', color: 'sky' }],
      },
      {
        san: 'd5',
        note: 'Black’s most principled counter-blow: strike back in the center right away.',
        arrows: [{ from: 'd5', to: 'e4', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'exd5',
        note: 'Accept the pawn trade to open the e-file and keep Black’s king exposed.',
      },
      {
        san: 'Nf6',
        note: 'Black develops and targets your advanced d5 pawn.',
        arrows: [{ from: 'f6', to: 'd5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Bc4',
        note: 'Develop actively toward the weak f7 square and get ready to castle into an open f-file attack.',
        arrows: [{ from: 'c4', to: 'f7', color: 'emerald' }],
        squareHighlights: [{ square: 'f7', color: 'rose' }],
      },
    ],
  },
  {
    id: 'op-catalan-white',
    openingName: 'Catalan Opening',
    variationName: 'Open Main Line',
    side: 'w',
    difficulty: 'hard',
    summary: 'Combine Queen’s Gambit space with a fierce g2 fianchetto that radiates long-term pressure down the h1–a8 diagonal.',
    moves: [
      {
        san: 'd4',
        note: 'Occupy the center and keep control over e5.',
      },
      {
        san: 'Nf6',
        note: 'Black develops flexibly while preventing an immediate e4.',
      },
      {
        san: 'c4',
        note: 'Claim queenside space and challenge the d5 square.',
      },
      {
        san: 'e6',
        note: 'Black opens the dark-squared bishop and prepares …d5.',
      },
      {
        san: 'g3',
        note: 'The Catalan signature: prepare to fianchetto your light-squared bishop onto the long diagonal.',
        squareHighlights: [{ square: 'g2', color: 'sky' }],
      },
      {
        san: 'd5',
        note: 'Black stakes a classical central claim.',
      },
      {
        san: 'Bg2',
        note: 'Place the bishop on the monster h1–a8 diagonal eyeing d5, c6, and b7.',
        arrows: [{ from: 'g2', to: 'd5', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'dxc4',
        note: 'Black accepts the Open Catalan pawn, testing your long-diagonal compensation.',
      },
      {
        san: 'Nf3',
        note: 'Develop smoothly toward the center, keeping e5 covered while preparing O-O and regaining c4 on your terms.',
        arrows: [{ from: 'g2', to: 'b7', color: 'emerald', opacity: 0.6 }],
        squareHighlights: [{ square: 'e5', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-jobava-london-white',
    openingName: 'Jobava London',
    variationName: 'Dynamic Nb5',
    side: 'w',
    difficulty: 'medium',
    summary: 'Pair the London bishop on f4 with an aggressive Nc3 knight to threaten Nb5 and target c7 immediately.',
    moves: [
      {
        san: 'd4',
        note: 'Control the center and open the diagonal for your dark-squared bishop.',
      },
      {
        san: 'd5',
        note: 'Black stakes an equal foothold in the center.',
      },
      {
        san: 'Nc3',
        note: 'The Jobava twist! Instead of c3, bring the knight out actively to support e4 and eye b5.',
        arrows: [{ from: 'c3', to: 'b5', color: 'sky', opacity: 0.75 }],
      },
      {
        san: 'Nf6',
        note: 'Black develops smoothly and controls e4.',
      },
      {
        san: 'Bf4',
        note: 'Deploy the dark-squared bishop directly at Black’s c7 square.',
        arrows: [{ from: 'f4', to: 'c7', color: 'emerald', opacity: 0.75 }],
        squareHighlights: [{ square: 'c7', color: 'rose' }],
      },
      {
        san: 'e6',
        note: 'Black opens the f8 bishop, leaving the b5–c7 invasion route open for a moment.',
      },
      {
        san: 'Nb5',
        note: 'Strike immediately! Attack c7 with both knight and bishop, forcing Black onto the defensive.',
        arrows: [
          { from: 'b5', to: 'c7', color: 'emerald' },
          { from: 'f4', to: 'c7', color: 'emerald', opacity: 0.75 },
        ],
      },
      {
        san: 'Na6',
        note: 'Black defends c7 awkwardly by parking the knight on the rim.',
      },
      {
        san: 'e3',
        note: 'Solidify your bishop chain and prepare Nf3, c4, or a timely kingside attack while Black untangles.',
        squareHighlights: [{ square: 'a6', color: 'amber' }],
      },
    ],
  },
  {
    id: 'op-evans-gambit-white',
    openingName: 'Evans Gambit',
    variationName: 'Accepted Main Line',
    side: 'w',
    difficulty: 'medium',
    summary: 'Sacrifice the b-pawn with tempo to build a massive c3–d4 pawn center and launch lightning-fast development.',
    moves: [
      {
        san: 'e4',
        note: 'Claim central space and open paths for your minor pieces.',
      },
      {
        san: 'e5',
        note: 'Black matches your central pawn.',
      },
      {
        san: 'Nf3',
        note: 'Develop with tempo by hitting e5.',
      },
      {
        san: 'Nc6',
        note: 'Black defends e5 solidly.',
      },
      {
        san: 'Bc4',
        note: 'Target Black’s tender f7 square right away.',
        arrows: [{ from: 'c4', to: 'f7', color: 'emerald' }],
      },
      {
        san: 'Bc5',
        note: 'Black mirrors your bishop development on the active diagonal.',
      },
      {
        san: 'b4',
        note: 'The Evans Gambit! Deflect Black’s bishop off c5 to gain vital tempi for your central steamroller.',
        arrows: [{ from: 'b4', to: 'c5', color: 'emerald' }],
      },
      {
        san: 'Bxb4',
        note: 'Black grabs the offered pawn, allowing your next tempo strike.',
      },
      {
        san: 'c3',
        note: 'Attack the bishop again while preparing a crushing d4 center push and a deadly Qb3/O-O attack.',
        arrows: [{ from: 'c3', to: 'b4', color: 'emerald' }],
        squareHighlights: [{ square: 'd4', color: 'sky' }],
      },
    ],
  },
  {
    id: 'op-kia-white',
    openingName: "King's Indian Attack",
    variationName: 'Flexible Setup',
    side: 'w',
    difficulty: 'medium',
    summary: 'A universal attacking system pairing a kingside fianchetto with rapid castling and a thematic e4–e5 launch.',
    moves: [
      {
        san: 'Nf3',
        note: 'Keep your central options completely flexible while fighting for e5 and d4.',
      },
      {
        san: 'd5',
        note: 'Black stakes a classical claim in the center.',
      },
      {
        san: 'g3',
        note: 'Prepare the kingside fianchetto that anchors the entire King’s Indian Attack.',
        squareHighlights: [{ square: 'g2', color: 'sky' }],
      },
      {
        san: 'Nf6',
        note: 'Black develops the kingside knight naturally.',
      },
      {
        san: 'Bg2',
        note: 'Your bishop sweeps the long light-squared diagonal and guards your future king shelter.',
        arrows: [{ from: 'g2', to: 'd5', color: 'emerald', opacity: 0.7 }],
      },
      {
        san: 'e6',
        note: 'Black builds a solid central base and readies …Be7 and castling.',
      },
      {
        san: 'O-O',
        note: 'Tuck your king away early so your central and kingside play runs without risk.',
        squareHighlights: [{ square: 'g1', color: 'emerald' }],
      },
      {
        san: 'Be7',
        note: 'Black continues harmonious kingside development.',
      },
      {
        san: 'd3',
        note: 'Prevent …d4 clamps and prepare Nbd2 followed by the thematic e4 push.',
        arrows: [{ from: 'e2', to: 'e4', color: 'sky', opacity: 0.75 }],
      },
    ],
  },
  {
    id: 'op-caro-kann-classical-black',
    openingName: 'Caro-Kann Defense',
    variationName: 'Classical Variation',
    side: 'b',
    difficulty: 'medium',
    summary: 'Trade central pawns cleanly, deploy your light-squared bishop to f5 before closing with …e6, and maintain rock-solid structure.',
    moves: [
      {
        san: 'e4',
        note: 'White opens with the king pawn.',
      },
      {
        san: 'c6',
        note: 'Prepare …d5 with pawn support while keeping the c8 bishop free.',
      },
      {
        san: 'd4',
        note: 'White constructs a broad pawn center.',
      },
      {
        san: 'd5',
        note: 'Challenge White’s e4 pawn directly.',
        arrows: [{ from: 'd5', to: 'e4', color: 'emerald' }],
      },
      {
        san: 'Nc3',
        note: 'White defends e4 and keeps tension in the center.',
      },
      {
        san: 'dxe4',
        note: 'Release the tension to clear the d5 square and simplify into your preferred structure.',
      },
      {
        san: 'Nxe4',
        note: 'White recaptures centrally with the knight.',
      },
      {
        san: 'Bf5',
        note: 'The Classical Caro-Kann signature! Develop your bishop with tempo by attacking the e4 knight.',
        arrows: [{ from: 'f5', to: 'e4', color: 'emerald' }],
      },
      {
        san: 'Ng3',
        note: 'White retreats the knight while kicking your bishop.',
        arrows: [{ from: 'g3', to: 'f5', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Bg6',
        note: 'Tuck your bishop safely onto the active g6–b1 diagonal where it can’t be trapped and remains super useful.',
        arrows: [{ from: 'g6', to: 'b1', color: 'emerald', opacity: 0.75 }],
      },
    ],
  },
  {
    id: 'op-petroff-black',
    openingName: 'Petroff Defense',
    variationName: 'Classical Main Line',
    side: 'b',
    difficulty: 'medium',
    summary: 'Counter-attack e4 on move two instead of defending passively, achieving bulletproof classical symmetry and equality.',
    moves: [
      {
        san: 'e4',
        note: 'White claims the center.',
      },
      {
        san: 'e5',
        note: 'Meet White equally in the center.',
      },
      {
        san: 'Nf3',
        note: 'White attacks your e5 pawn.',
      },
      {
        san: 'Nf6',
        note: 'The Petroff counter-punch! Ignore the attack on e5 and hit White’s e4 pawn right back.',
        arrows: [{ from: 'f6', to: 'e4', color: 'emerald' }],
      },
      {
        san: 'Nxe5',
        note: 'White captures e5, testing whether you know the exact recapture order.',
      },
      {
        san: 'd6',
        note: 'Crucial accuracy: kick White’s knight BEFORE recapturing on e4 (never play …Nxe4? immediately).',
        arrows: [{ from: 'd6', to: 'e5', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White retreats the knight to safety.',
      },
      {
        san: 'Nxe4',
        note: 'Now safely regain the central pawn with an active knight outpost on e4.',
        squareHighlights: [{ square: 'e4', color: 'emerald' }],
      },
      {
        san: 'd4',
        note: 'White claims central space and prepares to challenge your e4 knight.',
      },
      {
        san: 'd5',
        note: 'Anchor your knight firmly on e4 while opening diagonals for both bishops — rock-solid equality!',
        arrows: [{ from: 'd5', to: 'e4', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-grunfeld-black',
    openingName: 'Grünfeld Defense',
    variationName: 'Modern Exchange',
    side: 'b',
    difficulty: 'hard',
    summary: 'Let White occupy the center briefly, then immediately hammer d4 with …d5, …Bg7, and active piece pressure.',
    moves: [
      {
        san: 'd4',
        note: 'White takes central space with the queen pawn.',
      },
      {
        san: 'Nf6',
        note: 'Develop flexibly and stop e4.',
      },
      {
        san: 'c4',
        note: 'White expands on the queenside.',
      },
      {
        san: 'g6',
        note: 'Prepare the fianchetto that powers Black’s dark-square counterplay.',
      },
      {
        san: 'Nc3',
        note: 'White develops naturally and prepares e4.',
      },
      {
        san: 'd5',
        note: 'The Grünfeld strike! Challenge White’s center head-on instead of playing passively.',
        arrows: [{ from: 'd5', to: 'c4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White develops calmly while maintaining central tension.',
      },
      {
        san: 'Bg7',
        note: 'Deploy the powerhouse bishop onto the h8–a1 diagonal, aiming straight at d4.',
        arrows: [{ from: 'g7', to: 'd4', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'cxd5',
        note: 'White clarifies the center, inviting you to activate your knight.',
      },
      {
        san: 'Nxd5',
        note: 'Centralize strongly with combined pressure from your knight and Bg7 against d4 and c3.',
        arrows: [
          { from: 'd5', to: 'c3', color: 'emerald', opacity: 0.75 },
          { from: 'g7', to: 'd4', color: 'sky', opacity: 0.65 },
        ],
      },
    ],
  },
  {
    id: 'op-dutch-leningrad-black',
    openingName: 'Dutch Defense',
    variationName: 'Leningrad Setup',
    side: 'b',
    difficulty: 'hard',
    summary: 'Fight aggressively for e4 with …f5, pair it with a King’s Indian fianchetto, and play dynamically for …e5.',
    moves: [
      {
        san: 'd4',
        note: 'White occupies the center.',
      },
      {
        san: 'f5',
        note: 'The bold Dutch Defense: immediately clamp down on e4 and create sharp asymmetrical winning chances.',
        squareHighlights: [{ square: 'e4', color: 'emerald' }],
      },
      {
        san: 'g3',
        note: 'White prepares the strongest positional reply: a kingside fianchetto eyeing the weakened diagonal.',
      },
      {
        san: 'Nf6',
        note: 'Develop harmoniously and reinforce your iron grip on e4.',
        arrows: [{ from: 'f6', to: 'e4', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'Bg2',
        note: 'White completes the fianchetto targeting d5 and b7.',
      },
      {
        san: 'g6',
        note: 'Launch the Leningrad setup, preparing to fianchetto your own dark-squared bishop to g7.',
        arrows: [{ from: 'f8', to: 'g7', color: 'sky', opacity: 0.75 }],
      },
      {
        san: 'Nf3',
        note: 'White develops naturally and prepares to castle.',
      },
      {
        san: 'Bg7',
        note: 'Control the long dark diagonal and help prepare the freeing …d6 and …e5 breaks.',
        arrows: [{ from: 'g7', to: 'd4', color: 'emerald', opacity: 0.75 }],
      },
      {
        san: 'O-O',
        note: 'White secures the king first.',
      },
      {
        san: 'O-O',
        note: 'Castle smoothly! Next you’ll aim for …d6, …Qe8 or …Nc6, and the thematic …e5 counterattack.',
        squareHighlights: [{ square: 'g8', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-qga-black',
    openingName: "Queen's Gambit Accepted",
    variationName: 'Classical Defense',
    side: 'b',
    difficulty: 'medium',
    summary: 'Accept the gambit pawn temporarily to simplify White’s center, then hit back dynamically with …e6 and …c5.',
    moves: [
      {
        san: 'd4',
        note: 'White opens with the queen pawn.',
      },
      {
        san: 'd5',
        note: 'Claim an equal share of central space.',
      },
      {
        san: 'c4',
        note: 'White offers the Queen’s Gambit.',
      },
      {
        san: 'dxc4',
        note: 'Accept the pawn! You don’t try to cling to it forever — instead you gain rapid piece play and strike back centrally.',
        squareHighlights: [{ square: 'c4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White develops and prevents an early …e5 break.',
      },
      {
        san: 'Nf6',
        note: 'Develop actively toward the center while keeping an eye on e4.',
      },
      {
        san: 'e3',
        note: 'White opens the f1 bishop to recapture c4.',
      },
      {
        san: 'e6',
        note: 'Open the dark-squared bishop and prepare the freeing …c5 break.',
        arrows: [{ from: 'c7', to: 'c5', color: 'sky', opacity: 0.75 }],
      },
      {
        san: 'Bxc4',
        note: 'White recaptures the pawn with harmonious development.',
      },
      {
        san: 'c5',
        note: 'The core QGA counter-strike! Immediately challenge White’s d4 pawn and free your queenside pieces.',
        arrows: [{ from: 'c5', to: 'd4', color: 'emerald' }],
      },
    ],
  },
  {
    id: 'op-sicilian-najdorf-black',
    openingName: 'Sicilian Defense',
    variationName: 'Najdorf Setup',
    side: 'b',
    difficulty: 'hard',
    summary: 'The sharpest, most respected Sicilian weapon: fight asymmetrically for d4 and play …a6 to stop Bb5 and launch …e5 or …b5.',
    moves: [
      {
        san: 'e4',
        note: 'White stakes the center with the king pawn.',
      },
      {
        san: 'c5',
        note: 'Fight asymmetrically for d4 — ready to swap a flank pawn for White’s center pawn.',
        squareHighlights: [{ square: 'd4', color: 'emerald' }],
      },
      {
        san: 'Nf3',
        note: 'White prepares to open the center with d4.',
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
        note: 'Capture the d-pawn to secure the semi-open c-file for your rook and queenside attack.',
        squareHighlights: [{ square: 'c8', color: 'sky' }],
      },
      {
        san: 'Nxd4',
        note: 'White centralizes the knight.',
      },
      {
        san: 'Nf6',
        note: 'Develop with tempo by attacking White’s e4 pawn.',
        arrows: [{ from: 'f6', to: 'e4', color: 'amber', opacity: 0.75 }],
      },
      {
        san: 'Nc3',
        note: 'White defends e4 naturally.',
      },
      {
        san: 'a6',
        note: 'The iconic Najdorf move! Guard b5 against Nb5/Bb5 checks and prepare either …e5 or queenside expansion with …b5.',
        squareHighlights: [{ square: 'b5', color: 'emerald' }],
        arrows: [{ from: 'e7', to: 'e5', color: 'sky', opacity: 0.7 }],
      },
    ],
  },
];
