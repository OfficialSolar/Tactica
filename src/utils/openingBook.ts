import { Chess } from 'chess.js';

/**
 * Curated offline opening book covering major classical and modern opening families.
 * Stores piece-placement + side-to-move keys (first 2 FEN fields) so transpositions match reliably.
 */
export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string[]; // SAN sequence from the standard starting position
}

export interface OpeningBookMove {
  san: string;
  uci: string;
  eco: string;
  name: string;
  lineCount: number;
}

export interface OpeningInfo {
  eco: string;
  name: string;
}

export interface OpeningPreset {
  id: string;
  eco: string;
  name: string;
  fen: string;
  moves: string[];
}

export const OPENING_LINES: OpeningEntry[] = [
  // =========================================================================
  // Foundational First Moves & Early Prefixes (preserve canonical parent names)
  // =========================================================================
  { eco: 'B00', name: "King's Pawn Opening", moves: ['e4'] },
  { eco: 'A40', name: "Queen's Pawn Opening", moves: ['d4'] },
  { eco: 'A10', name: 'English Opening', moves: ['c4'] },
  { eco: 'A04', name: 'Réti Opening', moves: ['Nf3'] },
  { eco: 'A00', name: "King's Fianchetto", moves: ['g3'] },
  { eco: 'A01', name: 'Nimzo-Larsen Attack', moves: ['b3'] },
  { eco: 'A02', name: "Bird's Opening", moves: ['f4'] },
  { eco: 'A00', name: 'Polish Opening', moves: ['b4'] },
  { eco: 'A00', name: 'Grob Opening', moves: ['g4'] },
  { eco: 'A00', name: 'Van Geet Opening', moves: ['Nc3'] },
  { eco: 'A00', name: 'Mieses Opening', moves: ['d3'] },
  { eco: 'A00', name: "Van't Kruijs Opening", moves: ['e3'] },

  { eco: 'C20', name: "King's Pawn Opening", moves: ['e4', 'e5'] },
  { eco: 'C40', name: "King's Knight Opening", moves: ['e4', 'e5', 'Nf3'] },
  { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { eco: 'B27', name: 'Sicilian Defense', moves: ['e4', 'c5', 'Nf3'] },
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'] },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
  { eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5'] },
  { eco: 'B00', name: 'Nimzowitsch Defense', moves: ['e4', 'Nc6'] },
  { eco: 'B00', name: 'Owen Defense', moves: ['e4', 'b6'] },
  { eco: 'B02', name: 'Alekhine Defense', moves: ['e4', 'Nf6'] },
  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6'] },
  { eco: 'B06', name: 'Modern Defense', moves: ['e4', 'g6'] },

  { eco: 'D00', name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
  { eco: 'D06', name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
  { eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'D00', name: 'London System', moves: ['d4', 'd5', 'Bf4'] },
  { eco: 'A45', name: 'Indian Defense', moves: ['d4', 'Nf6'] },
  { eco: 'A50', name: 'Indian Defense', moves: ['d4', 'Nf6', 'c4'] },
  { eco: 'A45', name: 'London System', moves: ['d4', 'Nf6', 'Bf4'] },
  { eco: 'A80', name: 'Dutch Defense', moves: ['d4', 'f5'] },
  { eco: 'A43', name: 'Old Benoni Defense', moves: ['d4', 'c5'] },
  { eco: 'A40', name: 'Horwitz Defense', moves: ['d4', 'e6'] },

  // =========================================================================
  // Open Games (1. e4 e5) — C20–C99
  // =========================================================================
  // Italian Game (C50–C59)
  { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C50', name: 'Italian Game: Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { eco: 'C53', name: 'Giuoco Piano: Classical', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4'] },
  { eco: 'C54', name: 'Giuoco Pianissimo', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'] },
  { eco: 'C54', name: 'Giuoco Pianissimo: O-O', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'a6', 'O-O', 'd6'] },
  { eco: 'C50', name: 'Italian Game: Hungarian Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Be7', 'd4', 'd6'] },
  { eco: 'C51', name: 'Italian Game: Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3'] },
  { eco: 'C51', name: 'Evans Gambit: Ba5 Main Line', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4', 'exd4', 'O-O'] },
  { eco: 'C52', name: 'Evans Gambit: Accepted Be7', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Be7', 'd4', 'Na5'] },
  { eco: 'C51', name: 'Evans Gambit Declined', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bb6', 'a4', 'a6'] },
  { eco: 'C55', name: 'Italian Game: Two Knights', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C55', name: 'Two Knights: Modern Bishop', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7'] },
  { eco: 'C55', name: 'Two Knights: Canal/4.d3 Bc5', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5', 'O-O', 'd6'] },
  { eco: 'C56', name: 'Two Knights: Modern d4', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd4', 'exd4', 'O-O', 'Nxe4'] },
  { eco: 'C57', name: 'Two Knights: Knight Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'] },
  { eco: 'C57', name: 'Two Knights: Traxler Counterattack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'Bc5'] },
  { eco: 'C57', name: 'Two Knights: Fried Liver', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'] },
  { eco: 'C58', name: 'Two Knights: Polerio Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6', 'dxc6', 'bxc6', 'Be2'] },
  { eco: 'C50', name: 'Italian Game: Rousseau Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'f5'] },

  // Ruy Lopez (C60–C99)
  { eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C60', name: 'Ruy Lopez: Cozio Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nge7'] },
  { eco: 'C62', name: 'Ruy Lopez: Old Steinitz', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'd6', 'd4', 'Bd7'] },
  { eco: 'C63', name: 'Ruy Lopez: Schliemann Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'f5', 'Nc3', 'fxe4', 'Nxe4'] },
  { eco: 'C64', name: 'Ruy Lopez: Classical Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Bc5', 'c3', 'Nf6'] },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Endgame', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'] },
  { eco: 'C65', name: 'Ruy Lopez: Anti-Berlin d3', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'd3', 'Bc5', 'O-O', 'd6'] },
  { eco: 'C68', name: 'Ruy Lopez: Exchange', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'] },
  { eco: 'C69', name: 'Ruy Lopez: Exchange Gligoric', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O', 'f6', 'd4', 'exd4', 'Nxd4'] },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'] },
  { eco: 'C77', name: 'Ruy Lopez: Morphy O-O', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'] },
  { eco: 'C78', name: 'Ruy Lopez: Arkhangelsk', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'b5', 'Bb3', 'Bb7'] },
  { eco: 'C80', name: 'Ruy Lopez: Open', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4', 'd4', 'b5', 'Bb3', 'd5'] },
  { eco: 'C84', name: 'Ruy Lopez: Closed', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'] },
  { eco: 'C88', name: 'Ruy Lopez: Closed Anti-Marshall', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'a4', 'Bb7'] },
  { eco: 'C89', name: 'Ruy Lopez: Marshall Attack', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'] },
  { eco: 'C92', name: 'Ruy Lopez: Zaitsev', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Bb7'] },
  { eco: 'C95', name: 'Ruy Lopez: Breyer', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8'] },
  { eco: 'C97', name: 'Ruy Lopez: Chigorin', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5'] },

  // Scotch Game (C44–C45)
  { eco: 'C45', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { eco: 'C45', name: 'Scotch Game: Classical', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3'] },
  { eco: 'C45', name: 'Scotch Game: Schmidt', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7'] },
  { eco: 'C45', name: 'Scotch Game: Mieses', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4', 'Ba6'] },
  { eco: 'C44', name: 'Scotch Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Bc5', 'c3', 'Nf6'] },

  // Four Knights, Petroff, Philidor, King's Gambit, Vienna, Others
  { eco: 'C46', name: 'Four Knights Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { eco: 'C48', name: 'Four Knights: Spanish', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O'] },
  { eco: 'C47', name: 'Four Knights: Scotch', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'exd4', 'Nxd4', 'Bb4'] },
  { eco: 'C47', name: 'Four Knights: Belgrade Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'exd4', 'Nd5'] },
  { eco: 'C50', name: 'Four Knights: Italian', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bc4', 'Nxe4'] },
  { eco: 'C42', name: 'Petroff Defense', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'] },
  { eco: 'C42', name: 'Petroff: Classical Main Line', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Be7', 'O-O', 'Nc6'] },
  { eco: 'C43', name: 'Petroff: Modern Attack', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'd4', 'Nxe4', 'Bd3', 'd5', 'Nxe5', 'Nd7'] },
  { eco: 'C42', name: 'Petroff: Stafford Gambit', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6'] },
  { eco: 'C41', name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7'] },
  { eco: 'C41', name: 'Philidor: Hanham', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nd7', 'Bc4', 'c6', 'O-O', 'Be7'] },
  { eco: 'C41', name: 'Philidor: Exchange', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3', 'Be7'] },
  { eco: 'C30', name: "King's Gambit", moves: ['e4', 'e5', 'f4'] },
  { eco: 'C33', name: "King's Gambit Accepted", moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3'] },
  { eco: 'C34', name: "King's Gambit: Fischer Defense", moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd6', 'd4', 'g5', 'h4', 'g4'] },
  { eco: 'C36', name: "King's Gambit: Modern Abbazia", moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd5', 'exd5', 'Nf6', 'Bc4', 'Nxd5'] },
  { eco: 'C33', name: "King's Gambit: Bishop's Gambit", moves: ['e4', 'e5', 'f4', 'exf4', 'Bc4', 'Qh4+', 'Kf1'] },
  { eco: 'C30', name: "King's Gambit Declined", moves: ['e4', 'e5', 'f4', 'Bc5', 'Nf3', 'd6', 'c3', 'Nf6'] },
  { eco: 'C31', name: "King's Gambit: Falkbeer Countergambit", moves: ['e4', 'e5', 'f4', 'd5', 'exd5', 'e4', 'd3', 'Nf6'] },
  { eco: 'C25', name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3', 'Nf6'] },
  { eco: 'C29', name: 'Vienna Gambit', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3'] },
  { eco: 'C28', name: 'Vienna Game: Main Line', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6', 'd3', 'Bb4'] },
  { eco: 'C27', name: 'Vienna Game: Frankenstein-Dracula', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4', 'Qh5', 'Nd6', 'Bb3', 'Nc6'] },
  { eco: 'C23', name: "Bishop's Opening", moves: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6', 'Nf3', 'd5'] },
  { eco: 'C44', name: 'Ponziani Opening', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'c3', 'd5', 'Qa4', 'Nf6'] },
  { eco: 'C22', name: 'Center Game', moves: ['e4', 'e5', 'd4', 'exd4', 'Qxd4', 'Nc6', 'Qe3', 'Nf6'] },
  { eco: 'C40', name: 'Latvian Gambit', moves: ['e4', 'e5', 'Nf3', 'f5', 'Nxe5', 'Qf6'] },
  { eco: 'C40', name: 'Elephant Gambit', moves: ['e4', 'e5', 'Nf3', 'd5', 'exd5', 'Bd6'] },

  // =========================================================================
  // Sicilian Defense (1. e4 c5) — B20–B99
  // =========================================================================
  { eco: 'B50', name: 'Open Sicilian', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'] },
  { eco: 'B90', name: 'Sicilian Najdorf', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { eco: 'B90', name: 'Sicilian Najdorf: English Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3'] },
  { eco: 'B90', name: 'Sicilian Najdorf: 6.Be3 e6', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e6', 'f3', 'b5'] },
  { eco: 'B96', name: 'Sicilian Najdorf: Bg5 Main Line', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'] },
  { eco: 'B97', name: 'Sicilian Najdorf: Poisoned Pawn', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4', 'Qb6', 'Qd2', 'Qxb2'] },
  { eco: 'B92', name: 'Sicilian Najdorf: Opocensky 6.Be2', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2', 'e5', 'Nb3'] },
  { eco: 'B90', name: 'Sicilian Najdorf: Adams Attack 6.h3', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'h3', 'e5', 'Nde2'] },
  { eco: 'B88', name: 'Sicilian Najdorf: Fischer-Sozin 6.Bc4', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bc4', 'e6', 'Bb3'] },
  { eco: 'B76', name: 'Sicilian Dragon', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'] },
  { eco: 'B77', name: 'Sicilian Dragon: Yugoslav Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4'] },
  { eco: 'B72', name: 'Sicilian Dragon: Classical', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be2', 'Bg7', 'O-O', 'O-O'] },
  { eco: 'B36', name: 'Sicilian Accelerated Dragon', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6', 'c4', 'Bg7', 'Be3', 'Nf6'] },
  { eco: 'B27', name: 'Sicilian Hyper-Accelerated Dragon', moves: ['e4', 'c5', 'Nf3', 'g6', 'd4', 'cxd4', 'Nxd4', 'Bg7', 'c4', 'Nc6'] },
  { eco: 'B80', name: 'Sicilian Scheveningen', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6', 'Be2', 'a6', 'O-O', 'Be7'] },
  { eco: 'B81', name: 'Sicilian Scheveningen: Keres Attack', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6', 'g4', 'h6'] },
  { eco: 'B60', name: 'Sicilian Classical', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5', 'e6'] },
  { eco: 'B66', name: 'Sicilian Richter-Rauzer', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5', 'e6', 'Qd2', 'a6', 'O-O-O'] },
  { eco: 'B33', name: 'Sicilian Sveshnikov', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'] },
  { eco: 'B33', name: 'Sicilian Sveshnikov: Main Line', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'] },
  { eco: 'B32', name: 'Sicilian Kalashnikov', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'e5', 'Nb5', 'd6'] },
  { eco: 'B47', name: 'Sicilian Taimanov', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7'] },
  { eco: 'B45', name: 'Sicilian Four Knights', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Nf6', 'Ndb5', 'Bb4'] },
  { eco: 'B42', name: 'Sicilian Kan', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6', 'Bd3', 'Bc5'] },
  { eco: 'B41', name: 'Sicilian Kan: Maroczy Bind', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6', 'c4', 'Nf6', 'Nc3'] },
  { eco: 'B22', name: 'Sicilian Alapin', moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4', 'Nf6'] },
  { eco: 'B22', name: 'Sicilian Alapin: Nf6', moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6'] },
  { eco: 'B30', name: 'Sicilian Rossolimo', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7'] },
  { eco: 'B30', name: 'Sicilian Rossolimo: e6', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'e6', 'Bxc6', 'bxc6', 'd3'] },
  { eco: 'B52', name: 'Sicilian Moscow', moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7', 'O-O', 'Nc6'] },
  { eco: 'B25', name: 'Closed Sicilian', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6'] },
  { eco: 'B23', name: 'Grand Prix Attack', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'f4', 'g6', 'Nf3', 'Bg7', 'Bb5'] },
  { eco: 'B21', name: 'Smith-Morra Gambit', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3'] },
  { eco: 'B28', name: "Sicilian O'Kelly", moves: ['e4', 'c5', 'Nf3', 'a6', 'c3', 'd5'] },
  { eco: 'B50', name: 'Sicilian Prins', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'f3', 'e5'] },

  // =========================================================================
  // French Defense (1. e4 e6) — C00–C19
  // =========================================================================
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6', 'd4', 'd5'] },
  { eco: 'C02', name: 'French Advance', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'] },
  { eco: 'C02', name: 'French Advance: Milner-Barry Gambit', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Bd7'] },
  { eco: 'C15', name: 'French Winawer', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },
  { eco: 'C18', name: 'French Winawer: Main Line', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7', 'Qg4'] },
  { eco: 'C17', name: 'French Winawer: Advance 4.e5', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'Bd2', 'Ne7'] },
  { eco: 'C11', name: 'French Classical', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'] },
  { eco: 'C11', name: 'French Steinitz', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'e5', 'Nfd7', 'f4', 'c5', 'Nf3', 'Nc6'] },
  { eco: 'C11', name: 'French Burn', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'dxe4', 'Nxe4', 'Be7'] },
  { eco: 'C12', name: 'French McCutcheon', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Bb4', 'e5', 'h6'] },
  { eco: 'C03', name: 'French Tarrasch', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2'] },
  { eco: 'C05', name: 'French Tarrasch: Closed', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5', 'c3', 'Nc6'] },
  { eco: 'C07', name: 'French Tarrasch: Open', moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'Qxd5', 'Ngf3', 'cxd4'] },
  { eco: 'C01', name: 'French Exchange', moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Nf3', 'Nf6', 'Bd3', 'Bd6'] },
  { eco: 'C10', name: 'French Rubinstein', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Nf3', 'Ngf6'] },
  { eco: 'C00', name: "French: King's Indian Attack", moves: ['e4', 'e6', 'd3', 'd5', 'Nd2', 'Nf6', 'Ngf3', 'c5', 'g3'] },

  // =========================================================================
  // Caro-Kann, Scandinavian, Pirc, Modern, Alekhine — B00–B19
  // =========================================================================
  { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6', 'd4', 'd5'] },
  { eco: 'B12', name: 'Caro-Kann Advance', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'] },
  { eco: 'B12', name: 'Caro-Kann Advance: Short', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'] },
  { eco: 'B12', name: 'Caro-Kann Advance: Tal', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'h4', 'h5'] },
  { eco: 'B18', name: 'Caro-Kann Classical', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'] },
  { eco: 'B17', name: 'Caro-Kann Karpov', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Ng5', 'Ngf6'] },
  { eco: 'B15', name: 'Caro-Kann Tartakower', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Nxf6+', 'exf6'] },
  { eco: 'B13', name: 'Caro-Kann Exchange', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6'] },
  { eco: 'B13', name: 'Caro-Kann Panov', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3', 'e6'] },
  { eco: 'B11', name: 'Caro-Kann Two Knights', moves: ['e4', 'c6', 'Nf3', 'd5', 'Nc3', 'Bg4', 'h3', 'Bxf3', 'Qxf3', 'e6'] },
  { eco: 'B12', name: 'Caro-Kann Fantasy', moves: ['e4', 'c6', 'd4', 'd5', 'f3', 'dxe4', 'fxe4', 'e5'] },

  { eco: 'B01', name: 'Scandinavian Defense: Qa5', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6'] },
  { eco: 'B01', name: 'Scandinavian Defense: Qd6', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6'] },
  { eco: 'B01', name: 'Scandinavian Defense: Qd8', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd8', 'd4', 'Nf6'] },
  { eco: 'B01', name: 'Scandinavian: Modern', moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5', 'Nf3', 'g6'] },
  { eco: 'B01', name: 'Scandinavian: Portuguese Gambit', moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Bg4'] },

  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B09', name: 'Pirc Defense: Austrian Attack', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Bg7', 'Nf3', 'O-O'] },
  { eco: 'B08', name: 'Pirc Defense: Classical', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'] },
  { eco: 'B07', name: 'Pirc Defense: 150 Attack', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'c6'] },
  { eco: 'B07', name: 'Pirc Defense: Byrne', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Bg5', 'Bg7', 'Qd2'] },

  { eco: 'B06', name: 'Modern Defense', moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'] },
  { eco: 'B06', name: 'Modern Defense: Averbakh', moves: ['e4', 'g6', 'd4', 'Bg7', 'c4', 'd6', 'Nc3', 'Nc6'] },
  { eco: 'B06', name: 'Modern Defense: Pterodactyl', moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'c5', 'Nf3', 'Qa5'] },

  { eco: 'B02', name: 'Alekhine Defense', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'] },
  { eco: 'B04', name: 'Alekhine Defense: Modern', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'Bg4', 'Be2', 'e6'] },
  { eco: 'B03', name: 'Alekhine Defense: Four Pawns', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6', 'f4', 'dxe5', 'fxe5'] },
  { eco: 'B03', name: 'Alekhine Defense: Exchange', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'c4', 'Nb6', 'exd6', 'cxd6'] },

  // =========================================================================
  // Queen's Gambit & 1. d4 d5 — D00–D69
  // =========================================================================
  { eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D37', name: 'QGD: Classical', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Be7', 'Bf4', 'O-O'] },
  { eco: 'D53', name: 'QGD: Main Line Bg5', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'] },
  { eco: 'D58', name: 'QGD: Tartakower', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6'] },
  { eco: 'D56', name: 'QGD: Lasker Defense', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'Ne4'] },
  { eco: 'D63', name: 'QGD: Orthodox Defense', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6'] },
  { eco: 'D52', name: 'QGD: Cambridge Springs', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'e3', 'c6', 'Nf3', 'Qa5'] },
  { eco: 'D35', name: 'QGD: Exchange', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6', 'e3', 'Be7'] },
  { eco: 'D38', name: 'QGD: Ragozin', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3', 'Bb4', 'Bg5', 'h6'] },
  { eco: 'D37', name: 'QGD: Vienna', moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'e4', 'Bb4'] },
  { eco: 'D32', name: 'Tarrasch Defense', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5', 'cxd5', 'exd5', 'Nf3', 'Nc6'] },
  { eco: 'D08', name: 'Albin Countergambit', moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'Nf3', 'Nc6'] },

  { eco: 'D20', name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D27', name: 'QGA: Classical Main Line', moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'] },
  { eco: 'D24', name: 'QGA: Central e4', moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'Nc3', 'a6', 'e4', 'b5'] },
  { eco: 'D23', name: 'QGA: Mannheim', moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'Qa4+', 'Nc6'] },

  { eco: 'D15', name: 'Slav Defense: Three Knights', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'] },
  { eco: 'D17', name: 'Slav Defense: Czech', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6'] },
  { eco: 'D13', name: 'Slav Defense: Exchange', moves: ['d4', 'd5', 'c4', 'c6', 'cxd5', 'cxd5', 'Nc3', 'Nf6', 'Bf4', 'Nc6'] },
  { eco: 'D11', name: 'Slav Defense: Quiet', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'e3', 'Bf5', 'Nc3', 'e6'] },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'] },
  { eco: 'D44', name: 'Semi-Slav: Botvinnik', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'Bg5', 'dxc4', 'e4', 'b5'] },
  { eco: 'D44', name: 'Semi-Slav: Anti-Moscow', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'Bg5', 'h6', 'Bh4', 'dxc4'] },
  { eco: 'D47', name: 'Semi-Slav: Meran', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4', 'Bxc4', 'b5'] },
  { eco: 'D31', name: 'Semi-Slav: Noteboom', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c6', 'Nf3', 'dxc4', 'a4', 'Bb4'] },

  // Catalan (E00–E09)
  { eco: 'E00', name: 'Catalan Opening', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'] },
  { eco: 'E06', name: 'Catalan: Closed', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O', 'O-O', 'Nbd7'] },
  { eco: 'E04', name: 'Catalan: Open', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'a6', 'O-O'] },
  { eco: 'E02', name: 'Catalan: Open Classical', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Qa4+', 'Nbd7'] },

  // Queen's Pawn Specials (London, Jobava, Colle, Trompowsky, Torre, Veresov)
  { eco: 'D02', name: 'London System: Pyramid', moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'] },
  { eco: 'D00', name: 'London System: Jobava', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'] },
  { eco: 'D00', name: 'Jobava London: Nb5 Line', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4', 'e6', 'Nb5', 'Na6', 'e3'] },
  { eco: 'D05', name: 'Colle System', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'c3', 'Nc6'] },
  { eco: 'D05', name: 'Colle-Zukertort', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'b3', 'Nc6', 'Bb2'] },
  { eco: 'D00', name: 'Stonewall Attack', moves: ['d4', 'd5', 'e3', 'Nf6', 'Bd3', 'c5', 'c3', 'Nc6', 'f4'] },
  { eco: 'A45', name: 'Trompowsky Attack', moves: ['d4', 'Nf6', 'Bg5', 'Ne4', 'Bf4', 'd5', 'e3'] },
  { eco: 'A45', name: 'Trompowsky: 2...e6', moves: ['d4', 'Nf6', 'Bg5', 'e6', 'e4', 'h6', 'Bxf6', 'Qxf6'] },
  { eco: 'A46', name: 'Torre Attack', moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5', 'c5', 'e3'] },
  { eco: 'D01', name: 'Richter-Veresov Attack', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'Nf3'] },

  // =========================================================================
  // Indian Defenses (1. d4 Nf6) — A50–A99, E10–E99
  // =========================================================================
  // Nimzo-Indian (E20–E59)
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'E46', name: 'Nimzo-Indian: Rubinstein', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'] },
  { eco: 'E41', name: 'Nimzo-Indian: Hübner', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'c5', 'Bd3', 'Nc6', 'Nf3', 'Bxc3+', 'bxc3', 'd6'] },
  { eco: 'E32', name: 'Nimzo-Indian: Classical', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+', 'Qxc3'] },
  { eco: 'E24', name: 'Nimzo-Indian: Sämisch', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3', 'Bxc3+', 'bxc3', 'c5', 'e3'] },
  { eco: 'E21', name: 'Nimzo-Indian: Kasparov', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Nf3', 'c5', 'g3', 'O-O'] },
  { eco: 'E30', name: 'Nimzo-Indian: Leningrad', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Bg5', 'h6', 'Bh4', 'c5'] },

  // Queen's Indian & Bogo-Indian (E11–E19)
  { eco: 'E12', name: "Queen's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { eco: 'E15', name: "Queen's Indian: Fianchetto", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7', 'Bg2', 'Be7', 'O-O', 'O-O'] },
  { eco: 'E12', name: "Queen's Indian: Petrosian", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'a3', 'Bb7', 'Nc3', 'd5'] },
  { eco: 'E11', name: 'Bogo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+', 'Bd2', 'Qe7'] },
  { eco: 'E11', name: 'Bogo-Indian: Nbd2', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+', 'Nbd2', 'b6'] },

  // King's Indian Defense (E60–E99)
  { eco: 'E60', name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'] },
  { eco: 'E92', name: "King's Indian: Classical", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'] },
  { eco: 'E97', name: "King's Indian: Mar del Plata", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'] },
  { eco: 'E81', name: "King's Indian: Sämisch", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3', 'O-O', 'Be3', 'e5'] },
  { eco: 'E76', name: "King's Indian: Four Pawns", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f4', 'O-O', 'Nf3', 'c5'] },
  { eco: 'E62', name: "King's Indian: Fianchetto", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'Nf3', 'O-O', 'g3', 'd6', 'Bg2', 'Nc6'] },
  { eco: 'E73', name: "King's Indian: Averbakh", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Be2', 'O-O', 'Bg5', 'c5'] },
  { eco: 'E92', name: "King's Indian: Petrosian", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'd5', 'a5'] },

  // Grünfeld Defense (D70–D99)
  { eco: 'D80', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'D85', name: 'Grünfeld: Exchange', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'] },
  { eco: 'D87', name: 'Grünfeld: Classical Exchange', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7', 'Bc4', 'c5', 'Ne2', 'Nc6'] },
  { eco: 'D97', name: 'Grünfeld: Russian System', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Nf3', 'Bg7', 'Qb3', 'dxc4', 'Qxc4', 'O-O'] },
  { eco: 'D78', name: 'Grünfeld: Fianchetto', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Nf3', 'Bg7', 'g3', 'O-O', 'Bg2', 'c6'] },
  { eco: 'D92', name: 'Grünfeld: Hungarian', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Nf3', 'Bg7', 'Bf4', 'O-O', 'Rc1', 'c5'] },

  // Benoni & Benko (A56–A79)
  { eco: 'A60', name: 'Benoni Defense: Modern', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'] },
  { eco: 'A70', name: 'Benoni: Classical Main Line', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'e4', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'] },
  { eco: 'A62', name: 'Benoni: Fianchetto', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'Nf3', 'g6', 'g3', 'Bg7'] },
  { eco: 'A67', name: 'Benoni: Taimanov Four Pawns', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'e4', 'g6', 'f4', 'Bg7', 'Bb5+'] },
  { eco: 'A56', name: 'Benoni: Czech', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e5', 'Nc3', 'd6', 'e4', 'Be7'] },
  { eco: 'A57', name: 'Benko Gambit', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6'] },
  { eco: 'A58', name: 'Benko Gambit Accepted', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6', 'bxa6', 'Bxa6', 'Nc3', 'd6'] },
  { eco: 'A57', name: 'Benko Gambit Declined', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'Nf3', 'g6'] },

  // Dutch Defense (A80–A99)
  { eco: 'A84', name: 'Dutch Defense: Classical', moves: ['d4', 'f5', 'c4', 'Nf6', 'g3', 'e6', 'Bg2', 'Be7'] },
  { eco: 'A87', name: 'Dutch: Leningrad', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7', 'O-O', 'O-O'] },
  { eco: 'A90', name: 'Dutch: Stonewall', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'd5', 'O-O', 'Bd6'] },
  { eco: 'A82', name: 'Dutch: Staunton Gambit', moves: ['d4', 'f5', 'e4', 'fxe4', 'Nc3', 'Nf6', 'Bg5'] },

  // =========================================================================
  // Flank Openings (1. c4, 1. Nf3, 1. b3, 1. f4, etc.) — A00–A39
  // =========================================================================
  { eco: 'A20', name: 'English: Reversed Sicilian', moves: ['c4', 'e5'] },
  { eco: 'A28', name: 'English: Four Knights', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6'] },
  { eco: 'A26', name: 'English: Botvinnik System', moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'e4'] },
  { eco: 'A22', name: 'English: Bremen', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2'] },
  { eco: 'A30', name: 'English: Symmetrical', moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'Nf3', 'Nf6'] },
  { eco: 'A34', name: 'English: Symmetrical Main Line', moves: ['c4', 'c5', 'Nf3', 'Nf6', 'Nc3', 'd5', 'cxd5', 'Nxd5'] },
  { eco: 'A15', name: 'English: Anglo-Indian', moves: ['c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'Bb4'] },
  { eco: 'A13', name: 'English: Agincourt', moves: ['c4', 'e6', 'Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'Be7'] },
  { eco: 'A11', name: 'English: Caro-Kann Defensive', moves: ['c4', 'c6', 'Nf3', 'd5', 'g3', 'Nf6', 'Bg2'] },

  { eco: 'A09', name: 'Réti Opening: Advance', moves: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6'] },
  { eco: 'A09', name: 'Réti Opening: Accepted', moves: ['Nf3', 'd5', 'c4', 'dxc4', 'e3', 'Nf6', 'Bxc4'] },
  { eco: 'A07', name: "King's Indian Attack", moves: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'c6', 'O-O', 'Bf5'] },
  { eco: 'A07', name: "King's Indian Attack: e6 Setup", moves: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'e6', 'O-O', 'Be7', 'd3'] },
  { eco: 'A05', name: 'Modern Benoni-English', moves: ['Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'] },

  { eco: 'A01', name: 'Nimzo-Larsen Attack: Classical', moves: ['b3', 'e5', 'Bb2', 'Nc6', 'e3', 'Nf6', 'Bb5'] },
  { eco: 'A01', name: 'Nimzo-Larsen Attack: Modern', moves: ['b3', 'd5', 'Bb2', 'Nf6', 'e3', 'g6'] },
  { eco: 'A03', name: "Bird's Opening: Classical", moves: ['f4', 'd5', 'Nf3', 'Nf6', 'e3', 'g6', 'Be2', 'Bg7'] },
  { eco: 'A02', name: "Bird's Opening: From's Gambit", moves: ['f4', 'e5', 'fxe5', 'd6', 'exd6', 'Bxd6'] },
  { eco: 'A00', name: 'Polish Opening: Outflank', moves: ['b4', 'e5', 'Bb2', 'Bxb4', 'Bxe5'] },
  { eco: 'A00', name: 'Grob Opening: Spike', moves: ['g4', 'd5', 'Bg2', 'Bxg4', 'c4'] },
];

/**
 * Curated preset starting positions (4–8 plies deep) for Play vs. Bot opening picker.
 */
const PRESET_SPECS: Array<{ id: string; eco: string; name: string; moves: string[] }> = [
  { id: 'italian-game', eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { id: 'giuoco-piano', eco: 'C50', name: 'Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { id: 'two-knights', eco: 'C55', name: 'Two Knights Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { id: 'evans-gambit', eco: 'C51', name: 'Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4'] },
  { id: 'ruy-lopez', eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { id: 'ruy-berlin', eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { id: 'ruy-exchange', eco: 'C68', name: 'Ruy Lopez: Exchange', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'] },
  { id: 'scotch-game', eco: 'C45', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { id: 'four-knights', eco: 'C46', name: 'Four Knights Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { id: 'petroff-defense', eco: 'C42', name: 'Petroff Defense', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'] },
  { id: 'kings-gambit', eco: 'C33', name: "King's Gambit Accepted", moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3'] },
  { id: 'vienna-game', eco: 'C25', name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3', 'Nf6'] },
  { id: 'sicilian-open', eco: 'B50', name: 'Open Sicilian', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'] },
  { id: 'sicilian-alapin', eco: 'B22', name: 'Sicilian Alapin', moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4'] },
  { id: 'sicilian-rossolimo', eco: 'B30', name: 'Sicilian Rossolimo', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5'] },
  { id: 'closed-sicilian', eco: 'B25', name: 'Closed Sicilian', moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'] },
  { id: 'smith-morra', eco: 'B21', name: 'Smith-Morra Gambit', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3'] },
  { id: 'french-defense', eco: 'C00', name: 'French Defense', moves: ['e4', 'e6', 'd4', 'd5'] },
  { id: 'french-advance', eco: 'C02', name: 'French Advance', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6'] },
  { id: 'french-winawer', eco: 'C15', name: 'French Winawer', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },
  { id: 'caro-kann', eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6', 'd4', 'd5'] },
  { id: 'caro-kann-advance', eco: 'B12', name: 'Caro-Kann Advance', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'] },
  { id: 'scandinavian', eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'] },
  { id: 'pirc-defense', eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { id: 'alekhine-defense', eco: 'B02', name: 'Alekhine Defense', moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'] },
  { id: 'qgd', eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6'] },
  { id: 'qga', eco: 'D20', name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { id: 'slav-defense', eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
  { id: 'semi-slav', eco: 'D43', name: 'Semi-Slav Defense', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'] },
  { id: 'catalan', eco: 'E00', name: 'Catalan Opening', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'] },
  { id: 'london-system', eco: 'D02', name: 'London System', moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3'] },
  { id: 'jobava-london', eco: 'D00', name: 'Jobava London', moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'] },
  { id: 'trompowsky', eco: 'A45', name: 'Trompowsky Attack', moves: ['d4', 'Nf6', 'Bg5', 'Ne4', 'Bf4', 'd5'] },
  { id: 'nimzo-indian', eco: 'E20', name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { id: 'queens-indian', eco: 'E12', name: "Queen's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { id: 'kings-indian', eco: 'E60', name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'] },
  { id: 'grunfeld', eco: 'D80', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { id: 'benoni', eco: 'A60', name: 'Benoni Defense', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6'] },
  { id: 'benko-gambit', eco: 'A57', name: 'Benko Gambit', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6'] },
  { id: 'dutch-defense', eco: 'A80', name: 'Dutch Defense', moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6'] },
  { id: 'english-four-knights', eco: 'A28', name: 'English: Four Knights', moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6'] },
  { id: 'english-symmetrical', eco: 'A30', name: 'English: Symmetrical', moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6'] },
  { id: 'reti-opening', eco: 'A09', name: 'Réti Opening', moves: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6'] },
  { id: 'kings-indian-attack', eco: 'A07', name: "King's Indian Attack", moves: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'c6'] },
  { id: 'nimzo-larsen', eco: 'A01', name: 'Nimzo-Larsen Attack', moves: ['b3', 'e5', 'Bb2', 'Nc6', 'e3'] },
  { id: 'birds-opening', eco: 'A03', name: "Bird's Opening", moves: ['f4', 'd5', 'Nf3', 'Nf6', 'e3'] },
];

interface IndexedMoveEdge {
  san: string;
  uci: string;
  targetKey: string;
  lineCount: number;
}

let bookIndex: Map<string, OpeningInfo> | null = null;
let movesIndex: Map<string, Map<string, IndexedMoveEdge>> | null = null;
let cachedPresets: OpeningPreset[] | null = null;

function fenBookKey(fen: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]}`;
}

function buildIndices(): {
  infoMap: Map<string, OpeningInfo>;
  edgesMap: Map<string, Map<string, IndexedMoveEdge>>;
} {
  if (bookIndex && movesIndex) {
    return { infoMap: bookIndex, edgesMap: movesIndex };
  }

  const infoMap = new Map<string, OpeningInfo>();
  const edgesMap = new Map<string, Map<string, IndexedMoveEdge>>();
  const sorted = [...OPENING_LINES].sort((a, b) => a.moves.length - b.moves.length);

  for (const entry of sorted) {
    const chess = new Chess();
    const info: OpeningInfo = { eco: entry.eco, name: entry.name };
    for (const san of entry.moves) {
      const fromKey = fenBookKey(chess.fen());
      try {
        const res = chess.move(san);
        if (!res) break;
        const targetKey = fenBookKey(chess.fen());
        // Sorted shortest-first so general parent prefixes claim shared positions before deep lines
        if (!infoMap.has(targetKey)) {
          infoMap.set(targetKey, info);
        }

        const uci = `${res.from}${res.to}${res.promotion ?? ''}`;
        let edgeTable = edgesMap.get(fromKey);
        if (!edgeTable) {
          edgeTable = new Map<string, IndexedMoveEdge>();
          edgesMap.set(fromKey, edgeTable);
        }
        const existing = edgeTable.get(uci);
        if (existing) {
          existing.lineCount += 1;
        } else {
          edgeTable.set(uci, {
            san: res.san,
            uci,
            targetKey,
            lineCount: 1,
          });
        }
      } catch {
        break;
      }
    }
  }

  bookIndex = infoMap;
  movesIndex = edgesMap;
  return { infoMap, edgesMap };
}

/**
 * Looks up ECO code + opening name for the position reached after a move (ply 1..20).
 */
export function lookupOpeningInfo(fenAfterMove: string, ply: number): OpeningInfo | null {
  if (ply < 1 || ply > 20) return null;
  const key = fenBookKey(fenAfterMove);
  return buildIndices().infoMap.get(key) ?? null;
}

/**
 * Looks up whether the position reached after a move belongs to the curated offline opening book.
 * Returns the opening name string if found, or null otherwise.
 */
export function lookupOpeningBook(fenAfterMove: string, ply: number): string | null {
  return lookupOpeningInfo(fenAfterMove, ply)?.name ?? null;
}

/**
 * Returns the deepest recognized ECO code + opening name reached along a sequence of positions (ply 1..20).
 * Continues returning the last recognized opening once the game leaves book theory.
 */
export function findOpeningInfoForLine(
  positions: Array<{ fen: string; ply: number }>
): OpeningInfo | null {
  const index = buildIndices().infoMap;
  for (let i = positions.length - 1; i >= 0; i--) {
    const pos = positions[i];
    if (pos.ply < 1 || pos.ply > 20) continue;
    const match = index.get(fenBookKey(pos.fen));
    if (match) return match;
  }
  return null;
}

/**
 * Returns the deepest recognized opening name reached along a sequence of positions (ply 1..20).
 * Continues returning the last recognized opening once the game leaves book theory.
 */
export function findOpeningForLine(positions: Array<{ fen: string; ply: number }>): string | null {
  return findOpeningInfoForLine(positions)?.name ?? null;
}

/**
 * Returns the distinct next book continuations from `fen` (keyed by first 2 FEN fields for transpositions),
 * sorted by `lineCount` descending then `san`, with the canonical shortest-line ECO code and name.
 */
export function lookupOpeningMoves(fen: string): OpeningBookMove[] {
  const { infoMap, edgesMap } = buildIndices();
  const edgeTable = edgesMap.get(fenBookKey(fen));
  if (!edgeTable) return [];

  const results: OpeningBookMove[] = [];
  for (const edge of edgeTable.values()) {
    const targetInfo = infoMap.get(edge.targetKey);
    results.push({
      san: edge.san,
      uci: edge.uci,
      eco: targetInfo?.eco ?? '',
      name: targetInfo?.name ?? '',
      lineCount: edge.lineCount,
    });
  }

  results.sort((a, b) => {
    if (b.lineCount !== a.lineCount) return b.lineCount - a.lineCount;
    return a.san.localeCompare(b.san);
  });

  return results;
}

/**
 * Returns curated recognizable opening starting positions (4–8 plies deep, deduped, sorted by ECO then name)
 * suitable for the Play vs. Bot "Opening" preset picker.
 */
export function getOpeningPresets(): OpeningPreset[] {
  if (cachedPresets) return cachedPresets;

  const seenKeys = new Set<string>();
  const presets: OpeningPreset[] = [];

  for (const spec of PRESET_SPECS) {
    if (spec.moves.length < 4 || spec.moves.length > 8) continue;
    const chess = new Chess();
    let valid = true;
    for (const san of spec.moves) {
      try {
        if (!chess.move(san)) {
          valid = false;
          break;
        }
      } catch {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    const fen = chess.fen();
    const key = fenBookKey(fen);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    presets.push({
      id: spec.id,
      eco: spec.eco,
      name: spec.name,
      fen,
      moves: [...spec.moves],
    });
  }

  presets.sort((a, b) => {
    const ecoCmp = a.eco.localeCompare(b.eco);
    if (ecoCmp !== 0) return ecoCmp;
    return a.name.localeCompare(b.name);
  });

  cachedPresets = presets;
  return presets;
}

/**
 * Curated opening SAN sequences (>= 4 plies) exported for organic self-play puzzle mining.
 */
export const OPENING_LINE_SEQUENCES: readonly (readonly string[])[] = OPENING_LINES
  .filter((entry) => entry.moves.length >= 4)
  .map((entry) => entry.moves);
