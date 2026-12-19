export const PUZZLES = [
  {
    id: 'back-rank-1',
    title: 'Back Rank Strike',
    rating: 650,
    themes: ['Mate in 1', 'Back Rank'],
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    solution: ['a1a8'],
    hint: 'The Black king has no escape squares on the 7th rank.',
  },
  {
    id: 'scholars-finish',
    title: "Scholar's Finish",
    rating: 700,
    themes: ['Mate in 1', 'Battery'],
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solution: ['h5f7'],
    hint: 'Target the weakest square near the Black king with your queen.',
  },
  {
    id: 'smothered-1',
    title: 'Smothered Corner',
    rating: 900,
    themes: ['Mate in 1', 'Smothered Mate'],
    fen: '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1',
    solution: ['h6f7'],
    hint: 'Black pieces block every escape square around the king.',
  },
  {
    id: 'royal-fork',
    title: 'Royal Family Fork',
    rating: 1050,
    themes: ['Fork', 'Winning Material'],
    fen: '4k3/ppp2ppp/8/1q6/4N3/8/PPP2PPP/4K3 w - - 0 1',
    solution: ['e4d6', 'e8d8', 'd6b5'],
    hint: 'Look for a knight check that simultaneously attacks the queen.',
  },
  {
    id: 'skewer-win',
    title: 'Diagonal Skewer',
    rating: 1100,
    themes: ['Skewer', 'Endgame'],
    fen: '7r/8/5k2/8/1B6/8/8/4K3 w - - 0 1',
    solution: ['b4c3', 'f6f5', 'c3h8'],
    hint: 'Align your bishop to check the king and hit the rook behind it.',
  },
  {
    id: 'anastasia-mate',
    title: "Anastasia's Mate",
    rating: 1350,
    themes: ['Mate in 2', 'Sacrifice'],
    fen: '5r1k/4N1pp/8/8/8/7Q/R7/6K1 w - - 0 1',
    solution: ['h3h7', 'h8h7', 'a2h2'],
    hint: 'Draw the king onto the h-file with a queen sacrifice, then bring the rook over.',
  },
  {
    id: 'opera-mate',
    title: 'Morphy Opera Finale',
    rating: 1450,
    themes: ['Mate in 2', 'Deflection', 'Classic'],
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1',
    solution: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Sacrifice the queen on b8 to deflect the knight from defending d8.',
  },
  {
    id: 'arabian-mate',
    title: 'Arabian Mate',
    rating: 1250,
    themes: ['Mate in 1', 'Rook & Knight'],
    fen: '7k/8/5N2/8/8/8/6R1/6K1 w - - 0 1',
    solution: ['g2g8'],
    hint: 'The knight covers g8 and h7—deliver checkmate with the rook.',
  },
];

export const TEST_PRESETS = [
  {
    id: 'start',
    name: 'Starting Position',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  },
  {
    id: 'kiwipete',
    name: 'Kiwipete (Perft Stress Test)',
    fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  },
  {
    id: 'castling',
    name: 'Castling & Promotion Test',
    fen: 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
  },
  {
    id: 'ep-pin',
    name: 'En Passant Horizontal Pin Test',
    fen: '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  },
  {
    id: 'promotion',
    name: 'Underpromotion / Promotion',
    fen: '3k4/4P3/8/8/8/8/3p4/4K3 w - - 0 1',
  },
  {
    id: 'stalemate',
    name: 'Stalemate Trap (Qf7)',
    fen: '7k/8/6K1/8/8/5Q2/8/8 w - - 0 1',
  },
];

export const FAMOUS_PGN_PRESETS = [
  {
    id: 'opera',
    name: 'Opera Game (Morphy, 1858)',
    pgn: `[Event "Paris Opera"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'fools',
    name: "Fool's Mate (2 moves)",
    pgn: `[Event "Shortest Mate"]
[White "Novice"]
[Black "Opportunist"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`,
  },
];
