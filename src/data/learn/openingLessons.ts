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
];
