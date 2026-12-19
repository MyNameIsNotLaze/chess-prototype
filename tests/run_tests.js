import { ChessEngine, START_FEN } from '../js/engine.js';
import { analyzePosition, chooseBotMove } from '../js/ai.js';
import { PUZZLES, FAMOUS_PGN_PRESETS } from '../js/puzzles.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print(`FAIL: ${msg}`);
  } else {
    passed++;
  }
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    failed++;
    print(`FAIL: ${msg} — expected ${expected}, got ${actual}`);
  } else {
    passed++;
  }
}

function test(name, fn) {
  try {
    fn();
    print(`PASS: ${name}`);
  } catch (err) {
    failed++;
    print(`ERROR in ${name}: ${err && err.stack ? err.stack : err}`);
  }
}

test('Perft Starting Position (depths 1-3)', () => {
  const eng = new ChessEngine(START_FEN);
  assertEqual(eng.perft(1), 20, 'startpos perft(1)');
  assertEqual(eng.perft(2), 400, 'startpos perft(2)');
  assertEqual(eng.perft(3), 8902, 'startpos perft(3)');
});

test('Perft Kiwipete (depths 1-3)', () => {
  const eng = new ChessEngine('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assertEqual(eng.perft(1), 48, 'kiwipete perft(1)');
  assertEqual(eng.perft(2), 2039, 'kiwipete perft(2)');
  assertEqual(eng.perft(3), 97862, 'kiwipete perft(3)');
});

test('Perft Position 3 EP & Pins (depths 1-4)', () => {
  const eng = new ChessEngine('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assertEqual(eng.perft(1), 14, 'pos3 perft(1)');
  assertEqual(eng.perft(2), 191, 'pos3 perft(2)');
  assertEqual(eng.perft(3), 2812, 'pos3 perft(3)');
  assertEqual(eng.perft(4), 43238, 'pos3 perft(4)');
});

test('En Passant Horizontal Pin Edge Case', () => {
  const eng = new ChessEngine('8/8/8/8/k2p3R/8/2P5/4K3 w - - 0 1');
  const rec = eng.makeMove('c2c4');
  assert(rec !== null, 'c2c4 should be legal');
  const epIllegal = eng.makeMove('d4c3');
  assertEqual(epIllegal, null, 'd4c3 en passant must be illegal due to horizontal pin');
});

test('Castling Rules & Rights Revocation', () => {
  // Cannot castle through check (f1 attacked by Rf8)
  const eng1 = new ChessEngine('k4r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assertEqual(eng1.makeMove('O-O'), null, 'Cannot castle through check on f1');
  assert(eng1.makeMove('O-O-O') !== null, 'Queenside castling should be legal');

  // Rook capture revokes castling right
  const eng2 = new ChessEngine('r3k2r/8/8/8/8/8/1B6/4K3 w kq - 0 1');
  const cap = eng2.makeMove('Bxh8');
  assert(cap !== null, 'Bxh8 legal');
  assertEqual(eng2.castling & 4, 0, 'Black kingside castling revoked after h8 rook captured');
  assertEqual(eng2.castling & 8, 8, 'Black queenside castling still intact');
});

test('SAN Disambiguation & Promotion', () => {
  const eng = new ChessEngine('8/3P1k2/8/8/8/2N1N3/8/4K3 w - - 0 1');
  const r1 = eng.makeMove('c3d5');
  assertEqual(r1.san, 'Ncd5', 'Knight disambiguation by file');
  eng.undoMove();
  const r2 = eng.makeMove('d7d8n');
  assertEqual(r2.san, 'd8=N+', 'Underpromotion with check SAN');
});

test('Draw Detection (Stalemate, Repetition, 50-Move, Insufficient Material)', () => {
  // Stalemate
  const stale = new ChessEngine('7k/8/6K1/8/8/5Q2/8/8 w - - 0 1');
  stale.makeMove('Qf7');
  const stStatus = stale.getGameStatus();
  assert(stStatus.over && stStatus.reason === 'stalemate', 'Stalemate detected');

  // Threefold repetition
  const rep = new ChessEngine(START_FEN);
  const seq = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'];
  for (const m of seq) rep.makeMove(m);
  assert(rep.getGameStatus().reason === 'repetition', 'Threefold repetition detected');

  // Insufficient material: same-colored bishops
  const insuff = new ChessEngine('4k3/8/8/2b5/8/4B3/8/4K3 w - - 0 1');
  assert(insuff.isInsufficientMaterial(), 'K+B vs K+B same color square is insufficient');

  // Opposite-colored bishops is NOT insufficient
  const oppBishops = new ChessEngine('4k3/8/8/3b4/8/4B3/8/4K3 w - - 0 1');
  assert(!oppBishops.isInsufficientMaterial(), 'K+B vs K+B opposite color is sufficient');
});

test('PGN Opera Game Round-Trip', () => {
  const eng = new ChessEngine();
  const opera = FAMOUS_PGN_PRESETS.find((p) => p.id === 'opera');
  const plies = eng.loadPGN(opera.pgn);
  assertEqual(plies, 33, 'Opera game has 33 half-moves');
  const status = eng.getGameStatus();
  assertEqual(status.reason, 'checkmate', 'Opera game ends in checkmate');
  assertEqual(status.winner, 'w', 'White wins Opera game');
  const exported = eng.toPGN();
  assert(exported.includes('16. Qb8+ Nxb8 17. Rd8#'), 'Exported PGN contains finale');
});

test('All Puzzles Have Valid Legal Solutions', () => {
  for (const puz of PUZZLES) {
    const eng = new ChessEngine(puz.fen);
    for (let i = 0; i < puz.solution.length; i++) {
      const rec = eng.makeMove(puz.solution[i]);
      assert(rec !== null, `Puzzle ${puz.id} step ${i} (${puz.solution[i]}) must be legal`);
    }
    if (puz.themes.some((t) => t.startsWith('Mate'))) {
      assertEqual(eng.getGameStatus().reason, 'checkmate', `Puzzle ${puz.id} should end in checkmate`);
    }
  }
});

test('AI Search Finds Mate in 1 & Mate in 2', () => {
  const eng1 = new ChessEngine('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  const res1 = analyzePosition(eng1, 2);
  assertEqual(res1.san, 'Ra8#', 'AI finds Ra8# mate in 1');

  const eng2 = new ChessEngine('5r1k/4N1pp/8/8/8/7Q/R7/6K1 w - - 0 1');
  const res2 = analyzePosition(eng2, 3);
  assertEqual(res2.san, 'Qxh7+', 'AI finds Anastasia mate sacrifice Qxh7+');

  const botStart = new ChessEngine(START_FEN);
  const botRes = chooseBotMove(botStart, 'nelson');
  assert(botRes && botRes.move && botStart.makeMove(botRes.move) !== null, 'Bot produces valid move from startpos');
});

print(`\nSummary: ${passed} assertions passed, ${failed} failed.`);
if (failed > 0) {
  throw new Error(`${failed} test assertions failed`);
}
