import { PIECE_VALUES, pieceColor } from './engine.js';

const MATE_SCORE = 100000;
const INF = 1000000;

// Piece-square tables from White's perspective (a8 = 0 .. h1 = 63)
const PST = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 27, 27, 10,  5,  5,
     0,  0,  0, 24, 24,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-22,-22, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k_mg: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ],
  k_eg: [
    -50,-40,-30,-20,-20,-30,-40,-50,
    -30,-20,-10,  0,  0,-10,-20,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-30,  0,  0,  0,  0,-30,-30,
    -50,-30,-30,-30,-30,-30,-30,-50,
  ],
};

function mirrorSq(sq) {
  const r = sq >> 3;
  const c = sq & 7;
  return ((7 - r) << 3) + c;
}

export const BOTS = {
  martin: {
    id: 'martin',
    name: 'Martin',
    rating: 250,
    avatar: 'M',
    tagline: 'Friendly beginner who hangs pieces sometimes',
    depth: 1,
    noiseCp: 260,
    blunderChance: 0.35,
  },
  emir: {
    id: 'emir',
    name: 'Emir',
    rating: 800,
    avatar: 'E',
    tagline: 'Developing club player, spots basic tactics',
    depth: 2,
    noiseCp: 90,
    blunderChance: 0.12,
  },
  nelson: {
    id: 'nelson',
    name: 'Nelson',
    rating: 1300,
    avatar: 'N',
    tagline: 'Loves early queen attacks & sharp trades',
    depth: 2,
    noiseCp: 25,
    blunderChance: 0.03,
    quiescence: true,
  },
  sofia: {
    id: 'sofia',
    name: 'Sofia',
    rating: 1650,
    avatar: 'S',
    tagline: 'Solid positional & tactical thinker',
    depth: 3,
    noiseCp: 10,
    blunderChance: 0,
    quiescence: true,
  },
  magnus: {
    id: 'magnus',
    name: 'Magnus-Bot',
    rating: 2100,
    avatar: 'G',
    tagline: 'Relentless calculation & endgame precision',
    depth: 4,
    noiseCp: 0,
    blunderChance: 0,
    quiescence: true,
    maxTimeMs: 1100,
  },
};

export function evaluateWhite(engine) {
  let score = 0;
  let nonPawnMat = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = engine.board[sq];
    if (!p) continue;
    const t = p.toLowerCase();
    const isWhite = p === p.toUpperCase();
    if (t !== 'p' && t !== 'k') {
      nonPawnMat += PIECE_VALUES[t];
    }
    if (t === 'b') {
      if (isWhite) whiteBishops++;
      else blackBishops++;
    }
  }

  const isEndgame = nonPawnMat <= 2600;

  for (let sq = 0; sq < 64; sq++) {
    const p = engine.board[sq];
    if (!p) continue;
    const t = p.toLowerCase();
    const isWhite = p === p.toUpperCase();
    const tableSq = isWhite ? sq : mirrorSq(sq);

    let val = PIECE_VALUES[t];
    if (t === 'k') {
      val += isEndgame ? PST.k_eg[tableSq] : PST.k_mg[tableSq];
    } else {
      val += PST[t][tableSq];
    }

    score += isWhite ? val : -val;
  }

  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  return score;
}

function scoreMoveForOrdering(move) {
  let s = 0;
  if (move.captured) {
    const victim = PIECE_VALUES[move.captured.toLowerCase()] || 100;
    const attacker = PIECE_VALUES[move.piece.toLowerCase()] || 100;
    s += 10000 + victim * 10 - attacker;
  }
  if (move.promo) {
    s += 9000 + (PIECE_VALUES[move.promo.toLowerCase()] || 0);
  }
  if (move.isCastle) {
    s += 120;
  }
  return s;
}

function orderMoves(moves) {
  return moves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));
}

export class SearchEngine {
  constructor() {
    this.nodes = 0;
    this.deadline = Infinity;
    this.aborted = false;
  }

  quiescence(engine, alpha, beta, qDepth = 0) {
    this.nodes++;
    if ((this.nodes & 2047) === 0 && Date.now() > this.deadline) {
      this.aborted = true;
      return 0;
    }

    const colorSign = engine.turn === 'w' ? 1 : -1;
    const standPat = evaluateWhite(engine) * colorSign;

    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;
    if (qDepth >= 4) return alpha;

    const tacticalMoves = orderMoves(
      engine.generateLegalMoves().filter((m) => m.captured || m.promo)
    );

    for (let i = 0; i < tacticalMoves.length; i++) {
      engine.makeMoveFast(tacticalMoves[i], false);
      const score = -this.quiescence(engine, -beta, -alpha, qDepth + 1);
      engine.unmakeMoveFast();
      if (this.aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  negamax(engine, depth, alpha, beta, ply, useQuiescence = true) {
    this.nodes++;
    if ((this.nodes & 2047) === 0 && Date.now() > this.deadline) {
      this.aborted = true;
      return 0;
    }

    if (ply > 0 && (engine.halfmove >= 100 || engine.isThreefoldRepetition() || engine.isInsufficientMaterial())) {
      return 0;
    }

    const moves = engine.generateLegalMoves();
    if (moves.length === 0) {
      if (engine.inCheck(engine.turn)) {
        return -MATE_SCORE + ply;
      }
      return 0;
    }

    if (depth <= 0) {
      if (useQuiescence) {
        return this.quiescence(engine, alpha, beta, 0);
      }
      const sign = engine.turn === 'w' ? 1 : -1;
      return evaluateWhite(engine) * sign;
    }

    orderMoves(moves);

    let bestScore = -INF;
    for (let i = 0; i < moves.length; i++) {
      engine.makeMoveFast(moves[i], true);
      const score = -this.negamax(engine, depth - 1, -beta, -alpha, ply + 1, useQuiescence);
      engine.unmakeMoveFast();

      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        break;
      }
    }
    return bestScore;
  }

  findBestMove(engine, options = {}) {
    const {
      depth = 3,
      useQuiescence = true,
      maxTimeMs = 1500,
      noiseCp = 0,
      blunderChance = 0,
    } = options;

    const legal = engine.generateLegalMoves();
    if (legal.length === 0) return null;
    if (legal.length === 1) {
      const san = engine.moveToSAN(legal[0], legal);
      return { move: legal[0], san, scoreCp: 0, mateIn: null, nodes: 1 };
    }

    if (blunderChance > 0 && Math.random() < blunderChance) {
      const pick = legal[Math.floor(Math.random() * legal.length)];
      return {
        move: pick,
        san: engine.moveToSAN(pick, legal),
        scoreCp: 0,
        mateIn: null,
        nodes: 1,
      };
    }

    this.nodes = 0;
    this.aborted = false;
    this.deadline = Date.now() + maxTimeMs;

    orderMoves(legal);

    let globalBest = {
      move: legal[0],
      score: -INF,
    };

    // Iterative deepening up to target depth
    for (let d = 1; d <= depth; d++) {
      let currentBestMove = legal[0];
      let currentBestScore = -INF;
      const scoredMoves = [];

      for (let i = 0; i < legal.length; i++) {
        const m = legal[i];
        engine.makeMoveFast(m, true);
        const score = -this.negamax(engine, d - 1, -INF, INF, 1, useQuiescence);
        engine.unmakeMoveFast();

        if (this.aborted) break;

        scoredMoves.push({ move: m, score });
        if (score > currentBestScore) {
          currentBestScore = score;
          currentBestMove = m;
        }
      }

      if (this.aborted) break;

      if (noiseCp > 0 && d === depth) {
        for (const item of scoredMoves) {
          item.noisy = item.score + (Math.random() * 2 - 1) * noiseCp;
        }
        scoredMoves.sort((a, b) => b.noisy - a.noisy);
        globalBest = { move: scoredMoves[0].move, score: scoredMoves[0].score };
      } else {
        globalBest = { move: currentBestMove, score: currentBestScore };
      }

      // Put best move first for next iteration
      const idx = legal.indexOf(currentBestMove);
      if (idx > 0) {
        legal.splice(idx, 1);
        legal.unshift(currentBestMove);
      }

      if (Math.abs(globalBest.score) > MATE_SCORE - 50) {
        break;
      }
    }

    const whiteSign = engine.turn === 'w' ? 1 : -1;
    const whiteScore = globalBest.score * whiteSign;
    let mateIn = null;
    if (Math.abs(whiteScore) > MATE_SCORE - 100) {
      const plies = MATE_SCORE - Math.abs(whiteScore);
      const fullMoves = Math.ceil(plies / 2);
      mateIn = whiteScore > 0 ? fullMoves : -fullMoves;
    }

    return {
      move: globalBest.move,
      san: engine.moveToSAN(globalBest.move, legal),
      scoreCp: whiteScore,
      mateIn,
      nodes: this.nodes,
    };
  }
}

export function chooseBotMove(engine, botId) {
  const bot = BOTS[botId] || BOTS.nelson;
  const search = new SearchEngine();
  return search.findBestMove(engine, {
    depth: bot.depth,
    useQuiescence: Boolean(bot.quiescence),
    maxTimeMs: bot.maxTimeMs || 1000,
    noiseCp: bot.noiseCp || 0,
    blunderChance: bot.blunderChance || 0,
  });
}

export function analyzePosition(engine, depth = 3) {
  const search = new SearchEngine();
  const status = engine.getGameStatus();
  if (status.over) {
    if (status.reason === 'checkmate') {
      return {
        move: null,
        san: null,
        scoreCp: status.winner === 'w' ? MATE_SCORE : -MATE_SCORE,
        mateIn: 0,
        nodes: 0,
      };
    }
    return { move: null, san: null, scoreCp: 0, mateIn: null, nodes: 0 };
  }
  return search.findBestMove(engine, {
    depth,
    useQuiescence: true,
    maxTimeMs: 800,
    noiseCp: 0,
    blunderChance: 0,
  });
}
