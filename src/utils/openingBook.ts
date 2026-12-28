import { Chess } from 'chess.js';

/**
 * Curated offline opening book covering major classical and modern opening families.
 * Stores piece-placement + side-to-move keys (first 2 FEN fields) so transpositions match reliably.
 */
interface OpeningEntry {
  name: string;
  moves: string[]; // SAN sequence from the standard starting position
}

const OPENING_LINES: OpeningEntry[] = [
  // Open Games (1. e4 e5)
  { name: "King's Pawn Opening", moves: ['e4', 'e5'] },
  { name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { name: 'Ruy Lopez: Morphy Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'] },
  { name: 'Ruy Lopez: Closed', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'] },
  { name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4'] },
  { name: 'Ruy Lopez: Exchange', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'] },
  { name: 'Ruy Lopez: Open', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4'] },
  { name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { name: 'Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'] },
  { name: 'Italian Game: Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3'] },
  { name: 'Italian Game: Two Knights', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3'] },
  { name: 'Italian Game: Knight Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'] },
  { name: 'Italian Game: Fried Liver', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'] },
  { name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { name: 'Scotch Game: Classical', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6'] },
  { name: 'Scotch Game: Schmidt', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6'] },
  { name: 'Four Knights Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { name: 'Four Knights: Spanish', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4'] },
  { name: 'Petroff Defense', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'] },
  { name: 'Petroff: Modern Attack', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'd4', 'Nxe4', 'Bd3', 'd5'] },
  { name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7'] },
  { name: "King's Gambit", moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3'] },
  { name: "King's Gambit Declined", moves: ['e4', 'e5', 'f4', 'Bc5', 'Nf3', 'd6'] },
  { name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5'] },
  { name: 'Vienna Game: Falkbeer', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4'] },
  { name: "Bishop's Opening", moves: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6'] },
  { name: 'Ponziani Opening', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'c3', 'd5'] },
  { name: 'Center Game', moves: ['e4', 'e5', 'd4', 'exd4', 'Qxd4', 'Nc6'] },

  // Sicilian Defense (1. e4 c5)
  { name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { name: 'Open Sicilian', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'] },
  { name: 'Sicilian Najdorf', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3'] },
  { name: 'Sicilian Najdorf: English Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e6', 'f3'] },
  { name: 'Sicilian Najdorf: Bg5', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'] },
  { name: 'Sicilian Dragon', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'] },
  { name: 'Sicilian Scheveningen', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6', 'Be2', 'a6'] },
  { name: 'Sicilian Classical', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5', 'e6'] },
  { name: 'Sicilian Sveshnikov', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'] },
  { name: 'Sicilian Accelerated Dragon', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6', 'c4', 'Bg7'] },
  { name: 'Sicilian Kan', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6', 'Bd3'] },
  { name: 'Sicilian Taimanov', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7'] },
  { name: 'Sicilian Rossolimo', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7'] },
  { name: 'Sicilian Moscow', moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7'] },
  { name: 'Sicilian Alapin', moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4', 'Nf6'] },
  { name: 'Sicilian Alapin: Nf6', moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4'] },
  { name: 'Closed Sicilian', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6'] },
  { name: 'Grand Prix Attack', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'f4', 'g6', 'Nf3', 'Bg7'] },
  { name: 'Smith-Morra Gambit', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3'] },

  // French, Caro-Kann, Scandinavian, Pirc, Alekhine
  { name: 'French Defense', moves: ['e4', 'e6', 'd4', 'd5'] },
  { name: 'French Advance', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'] },
  { name: 'French Winawer', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3'] },
  { name: 'French Classical', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'] },
  { name: 'French Tarrasch', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5'] },
  { name: 'French Exchange', moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Nf3', 'Nf6'] },
  { name: 'Caro-Kann Defense', moves: ['e4', 'c6', 'd4', 'd5'] },
  { name: 'Caro-Kann Advance', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6'] },
  { name: 'Caro-Kann Classical', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'] },
  { name: 'Caro-Kann Exchange', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6'] },
  { name: 'Caro-Kann Panov', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3'] },
  { name: 'Caro-Kann Two Knights', moves: ['e4', 'c6', 'Nf3', 'd5', 'Nc3', 'Bg4'] },
  { name: 'Scandinavian Defense', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6'] },
  { name: 'Scandinavian: Modern', moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5', 'Nf3'] },
  { name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7'] },
  { name: 'Modern Defense', moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'] },
  { name: 'Alekhine Defense', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3'] },

  // Queen's Gambit & 1. d4 d5
  { name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
  { name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
  { name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'] },
  { name: 'QGD: Tartakower', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6'] },
  { name: 'QGD: Exchange', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6'] },
  { name: 'QGD: Ragozin', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Bb4'] },
  { name: 'QGD: Vienna', moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'Nc3', 'dxc4'] },
  { name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4'] },
  { name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'] },
  { name: 'Semi-Slav Defense', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7'] },
  { name: 'Catalan Opening', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'] },
  { name: 'Catalan: Open', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3'] },
  { name: 'London System', moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'] },
  { name: 'London System: Jobava', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'] },
  { name: 'Colle System', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5'] },
  { name: 'Trompowsky Attack', moves: ['d4', 'Nf6', 'Bg5', 'Ne4', 'Bf4', 'd5'] },
  { name: 'Torre Attack', moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5'] },
  { name: 'Albin Countergambit', moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4'] },

  // Indian Defenses (1. d4 Nf6)
  { name: 'Indian Defense', moves: ['d4', 'Nf6'] },
  { name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'] },
  { name: 'Nimzo-Indian: Classical', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+', 'Qxc3'] },
  { name: 'Nimzo-Indian: Sämisch', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3', 'Bxc3+', 'bxc3'] },
  { name: "Queen's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7', 'Bg2'] },
  { name: 'Bogo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+', 'Bd2'] },
  { name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'] },
  { name: "King's Indian: Sämisch", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3', 'O-O', 'Be3'] },
  { name: "King's Indian: Four Pawns", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f4', 'O-O', 'Nf3'] },
  { name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'] },
  { name: 'Grünfeld: Russian', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Nf3', 'Bg7', 'Qb3', 'dxc4', 'Qxc4'] },
  { name: 'Benoni Defense', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'] },
  { name: 'Benko Gambit', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6'] },
  { name: 'Dutch Defense', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3'] },
  { name: 'Dutch: Leningrad', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O'] },

  // Flank Openings (1. c4, 1. Nf3, 1. b3, 1. g3, 1. f4)
  { name: 'English Opening', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6'] },
  { name: 'English: Symmetrical', moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'] },
  { name: 'English: Anglo-Indian', moves: ['c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'Bb4'] },
  { name: 'English: Reversed Sicilian', moves: ['c4', 'e5', 'g3', 'Nf6', 'Bg2', 'd5', 'cxd5', 'Nxd5'] },
  { name: 'Réti Opening', moves: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6'] },
  { name: "King's Indian Attack", moves: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'c6', 'O-O'] },
  { name: 'Nimzo-Larsen Attack', moves: ['b3', 'e5', 'Bb2', 'Nc6', 'e3'] },
  { name: "Bird's Opening", moves: ['f4', 'd5', 'Nf3', 'Nf6', 'e3'] },
  { name: 'Modern Benoni-English', moves: ['Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'] },
  { name: 'Grob Opening', moves: ['g4', 'd5', 'Bg2'] },
  { name: 'Polish Opening', moves: ['b4', 'e5', 'Bb2'] },
  // Extra foundational first moves so standard replies get clean book recognition
  { name: "King's Pawn Opening", moves: ['e4'] },
  { name: "Queen's Pawn Opening", moves: ['d4'] },
  { name: 'English Opening', moves: ['c4'] },
  { name: 'Réti Opening', moves: ['Nf3'] },
  { name: 'London System', moves: ['d4', 'd5', 'Bf4'] },
  { name: 'London System', moves: ['d4', 'Nf6', 'Bf4'] },
  { name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
  { name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
  { name: 'French Defense', moves: ['e4', 'e6'] },
  { name: 'Scandinavian Defense', moves: ['e4', 'd5'] },
  { name: 'Dutch Defense', moves: ['d4', 'f5'] },
  { name: 'Nimzowitsch Defense', moves: ['e4', 'Nc6'] },
  { name: 'Owen Defense', moves: ['e4', 'b6'] },
  { name: "King's Fianchetto", moves: ['g3'] },
  { name: "King's Knight Opening", moves: ['e4', 'e5', 'Nf3'] },
  { name: 'Indian Defense', moves: ['d4', 'Nf6', 'c4'] },
  { name: 'Sicilian Defense', moves: ['e4', 'c5', 'Nf3'] },
];

let bookIndex: Map<string, string> | null = null;

function fenBookKey(fen: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]}`;
}

function getBookIndex(): Map<string, string> {
  if (bookIndex) return bookIndex;
  const map = new Map<string, string>();
  const sorted = [...OPENING_LINES].sort((a, b) => a.moves.length - b.moves.length);
  for (const entry of sorted) {
    const chess = new Chess();
    for (const san of entry.moves) {
      try {
        const res = chess.move(san);
        if (!res) break;
        const key = fenBookKey(chess.fen());
        // Sorted shortest-first so general parent prefixes claim shared positions before deep lines
        if (!map.has(key)) {
          map.set(key, entry.name);
        }
      } catch {
        break;
      }
    }
  }
  bookIndex = map;
  return map;
}

/**
 * Looks up whether the position reached after a move belongs to the curated offline opening book.
 * Returns the opening name string if found, or null otherwise.
 */
export function lookupOpeningBook(fenAfterMove: string, ply: number): string | null {
  if (ply < 1 || ply > 16) return null;
  const key = fenBookKey(fenAfterMove);
  return getBookIndex().get(key) ?? null;
}

/**
 * Returns the deepest recognized opening name reached along a sequence of positions (ply 1..16).
 * Continues returning the last recognized opening once the game leaves book theory.
 */
export function findOpeningForLine(positions: Array<{ fen: string; ply: number }>): string | null {
  const index = getBookIndex();
  for (let i = positions.length - 1; i >= 0; i--) {
    const pos = positions[i];
    if (pos.ply < 1 || pos.ply > 16) continue;
    const match = index.get(fenBookKey(pos.fen));
    if (match) return match;
  }
  return null;
}

/**
 * Curated opening SAN sequences (>= 4 plies) exported for organic self-play puzzle mining.
 */
export const OPENING_LINE_SEQUENCES: readonly (readonly string[])[] = OPENING_LINES
  .filter((entry) => entry.moves.length >= 4)
  .map((entry) => entry.moves);

