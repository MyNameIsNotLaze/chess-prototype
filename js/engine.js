// Pure JavaScript FIDE-compliant Chess Engine
// Square indexing: 0 = a8, 7 = h8, 56 = a1, 63 = h1

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = 'abcdefgh';
export const RANKS = '87654321';

export const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const CASTLE_MASK = new Array(64).fill(15);
CASTLE_MASK[0] = 15 & ~8;  // a8 -> revoke q
CASTLE_MASK[4] = 15 & ~12; // e8 -> revoke k, q
CASTLE_MASK[7] = 15 & ~4;  // h8 -> revoke k
CASTLE_MASK[56] = 15 & ~2; // a1 -> revoke Q
CASTLE_MASK[60] = 15 & ~3; // e1 -> revoke K, Q
CASTLE_MASK[63] = 15 & ~1; // h1 -> revoke K

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const KING_DELTAS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function sqToAlg(sq) {
  if (sq < 0 || sq > 63) return '-';
  return FILES[sq & 7] + RANKS[sq >> 3];
}

export function algToSq(alg) {
  if (!alg || alg.length < 2) return -1;
  const c = FILES.indexOf(alg[0]);
  const r = RANKS.indexOf(alg[1]);
  if (c === -1 || r === -1) return -1;
  return (r << 3) + c;
}

export function pieceColor(p) {
  if (!p) return null;
  return p === p.toUpperCase() ? 'w' : 'b';
}

export function pieceType(p) {
  return p ? p.toLowerCase() : null;
}

export function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

export class ChessEngine {
  constructor(fen = START_FEN) {
    this.board = new Array(64).fill(null);
    this.turn = 'w';
    this.castling = 15;
    this.ep = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.kingSq = { w: 60, b: 4 };
    this.undoStack = [];
    this.positionCounts = new Map();
    this.initialFen = fen;
    this.moveLog = []; // { move, san, fenAfter }
    this.loadFEN(fen);
  }

  clone() {
    const copy = new ChessEngine(this.toFEN());
    copy.positionCounts = new Map(this.positionCounts);
    copy.initialFen = this.initialFen;
    copy.moveLog = this.moveLog.map((entry) => ({ ...entry, move: { ...entry.move } }));
    return copy;
  }

  loadFEN(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error(`Invalid FEN: ${fen}`);
    }

    const [placement, turn, castlingStr, epStr, halfStr = '0', fullStr = '1'] = parts;
    const rows = placement.split('/');
    if (rows.length !== 8) {
      throw new Error(`Invalid FEN board placement: ${placement}`);
    }

    const newBoard = new Array(64).fill(null);
    const newKings = { w: -1, b: -1 };

    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          c += Number(ch);
        } else if ('pnbrqkPNBRQK'.includes(ch)) {
          if (c >= 8) throw new Error(`Invalid FEN row width at row ${r}`);
          const sq = (r << 3) + c;
          newBoard[sq] = ch;
          if (ch === 'K') newKings.w = sq;
          if (ch === 'k') newKings.b = sq;
          c++;
        } else {
          throw new Error(`Invalid FEN character '${ch}'`);
        }
      }
      if (c !== 8) {
        throw new Error(`Invalid FEN row length at row ${r}`);
      }
    }

    if (newKings.w === -1 || newKings.b === -1) {
      throw new Error('Invalid FEN: missing king');
    }

    if (turn !== 'w' && turn !== 'b') {
      throw new Error(`Invalid FEN active color: ${turn}`);
    }

    let castling = 0;
    if (castlingStr !== '-') {
      if (castlingStr.includes('K')) castling |= 1;
      if (castlingStr.includes('Q')) castling |= 2;
      if (castlingStr.includes('k')) castling |= 4;
      if (castlingStr.includes('q')) castling |= 8;
    }

    const ep = epStr === '-' ? -1 : algToSq(epStr);
    if (epStr !== '-' && ep === -1) {
      throw new Error(`Invalid FEN en passant square: ${epStr}`);
    }

    this.board = newBoard;
    this.turn = turn;
    this.castling = castling;
    this.ep = ep;
    this.halfmove = Math.max(0, parseInt(halfStr, 10) || 0);
    this.fullmove = Math.max(1, parseInt(fullStr, 10) || 1);
    this.kingSq = newKings;
    this.undoStack = [];
    this.moveLog = [];
    this.initialFen = this.toFEN();
    this.positionCounts = new Map();
    const key = this.getPositionKey();
    this.positionCounts.set(key, 1);
  }

  toFEN() {
    let placement = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[(r << 3) + c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            placement += empty;
            empty = 0;
          }
          placement += p;
        }
      }
      if (empty > 0) placement += empty;
      if (r < 7) placement += '/';
    }

    let castlingStr = '';
    if (this.castling & 1) castlingStr += 'K';
    if (this.castling & 2) castlingStr += 'Q';
    if (this.castling & 4) castlingStr += 'k';
    if (this.castling & 8) castlingStr += 'q';
    if (!castlingStr) castlingStr = '-';

    const epStr = this.ep === -1 ? '-' : sqToAlg(this.ep);
    return `${placement} ${this.turn} ${castlingStr} ${epStr} ${this.halfmove} ${this.fullmove}`;
  }

  getPositionKey() {
    let boardStr = '';
    for (let i = 0; i < 64; i++) {
      boardStr += this.board[i] || '.';
    }
    return `${boardStr}|${this.turn}|${this.castling}|${this.ep}`;
  }

  isSquareAttacked(sq, byColor) {
    const r = sq >> 3;
    const c = sq & 7;

    // Pawn attacks
    if (byColor === 'w') {
      // White pawns attack upwards (from r+1, c-1 and r+1, c+1)
      if (r < 7) {
        if (c > 0 && this.board[((r + 1) << 3) + c - 1] === 'P') return true;
        if (c < 7 && this.board[((r + 1) << 3) + c + 1] === 'P') return true;
      }
    } else {
      // Black pawns attack downwards (from r-1, c-1 and r-1, c+1)
      if (r > 0) {
        if (c > 0 && this.board[((r - 1) << 3) + c - 1] === 'p') return true;
        if (c < 7 && this.board[((r - 1) << 3) + c + 1] === 'p') return true;
      }
    }

    // Knight attacks
    const knightChar = byColor === 'w' ? 'N' : 'n';
    for (let i = 0; i < 8; i++) {
      const nr = r + KNIGHT_DELTAS[i][0];
      const nc = c + KNIGHT_DELTAS[i][1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        if (this.board[(nr << 3) + nc] === knightChar) return true;
      }
    }

    // King attacks
    const kingChar = byColor === 'w' ? 'K' : 'k';
    for (let i = 0; i < 8; i++) {
      const kr = r + KING_DELTAS[i][0];
      const kc = c + KING_DELTAS[i][1];
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
        if (this.board[(kr << 3) + kc] === kingChar) return true;
      }
    }

    // Diagonal rays (Bishop / Queen)
    const bishopChar = byColor === 'w' ? 'B' : 'b';
    const queenChar = byColor === 'w' ? 'Q' : 'q';
    for (let d = 0; d < 4; d++) {
      const dr = BISHOP_DIRS[d][0];
      const dc = BISHOP_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = this.board[(nr << 3) + nc];
        if (p) {
          if (p === bishopChar || p === queenChar) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // Orthogonal rays (Rook / Queen)
    const rookChar = byColor === 'w' ? 'R' : 'r';
    for (let d = 0; d < 4; d++) {
      const dr = ROOK_DIRS[d][0];
      const dc = ROOK_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = this.board[(nr << 3) + nc];
        if (p) {
          if (p === rookChar || p === queenChar) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  inCheck(color = this.turn) {
    return this.isSquareAttacked(this.kingSq[color], oppositeColor(color));
  }

  generatePseudoLegalMoves() {
    const moves = [];
    const us = this.turn;
    const them = oppositeColor(us);
    const pawnDir = us === 'w' ? -1 : 1;
    const startRank = us === 'w' ? 6 : 1;
    const promoRank = us === 'w' ? 0 : 7;
    const promos = us === 'w' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p || pieceColor(p) !== us) continue;

      const r = sq >> 3;
      const c = sq & 7;
      const type = p.toLowerCase();

      if (type === 'p') {
        const oneStepR = r + pawnDir;
        if (oneStepR >= 0 && oneStepR < 8) {
          const oneStepSq = (oneStepR << 3) + c;
          if (!this.board[oneStepSq]) {
            if (oneStepR === promoRank) {
              for (const pr of promos) {
                moves.push({ from: sq, to: oneStepSq, piece: p, captured: null, promo: pr, isEP: false, isCastle: false });
              }
            } else {
              moves.push({ from: sq, to: oneStepSq, piece: p, captured: null, promo: null, isEP: false, isCastle: false });
              if (r === startRank) {
                const twoStepSq = ((r + 2 * pawnDir) << 3) + c;
                if (!this.board[twoStepSq]) {
                  moves.push({ from: sq, to: twoStepSq, piece: p, captured: null, promo: null, isEP: false, isCastle: false });
                }
              }
            }
          }

          // Captures
          for (const dc of [-1, 1]) {
            const nc = c + dc;
            if (nc < 0 || nc >= 8) continue;
            const capSq = (oneStepR << 3) + nc;
            const target = this.board[capSq];
            if (target && pieceColor(target) === them) {
              if (oneStepR === promoRank) {
                for (const pr of promos) {
                  moves.push({ from: sq, to: capSq, piece: p, captured: target, promo: pr, isEP: false, isCastle: false });
                }
              } else {
                moves.push({ from: sq, to: capSq, piece: p, captured: target, promo: null, isEP: false, isCastle: false });
              }
            } else if (capSq === this.ep) {
              const epPawnSq = (r << 3) + nc;
              moves.push({
                from: sq,
                to: capSq,
                piece: p,
                captured: this.board[epPawnSq],
                promo: null,
                isEP: true,
                isCastle: false,
              });
            }
          }
        }
      } else if (type === 'n') {
        for (let i = 0; i < 8; i++) {
          const nr = r + KNIGHT_DELTAS[i][0];
          const nc = c + KNIGHT_DELTAS[i][1];
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const to = (nr << 3) + nc;
          const target = this.board[to];
          if (!target || pieceColor(target) === them) {
            moves.push({ from: sq, to, piece: p, captured: target, promo: null, isEP: false, isCastle: false });
          }
        }
      } else if (type === 'k') {
        for (let i = 0; i < 8; i++) {
          const nr = r + KING_DELTAS[i][0];
          const nc = c + KING_DELTAS[i][1];
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const to = (nr << 3) + nc;
          const target = this.board[to];
          if (!target || pieceColor(target) === them) {
            moves.push({ from: sq, to, piece: p, captured: target, promo: null, isEP: false, isCastle: false });
          }
        }

        // Castling
        if (us === 'w' && sq === 60) {
          if ((this.castling & 1) && !this.board[61] && !this.board[62] && this.board[63] === 'R') {
            if (!this.isSquareAttacked(60, 'b') && !this.isSquareAttacked(61, 'b') && !this.isSquareAttacked(62, 'b')) {
              moves.push({ from: 60, to: 62, piece: p, captured: null, promo: null, isEP: false, isCastle: 'K' });
            }
          }
          if ((this.castling & 2) && !this.board[59] && !this.board[58] && !this.board[57] && this.board[56] === 'R') {
            if (!this.isSquareAttacked(60, 'b') && !this.isSquareAttacked(59, 'b') && !this.isSquareAttacked(58, 'b')) {
              moves.push({ from: 60, to: 58, piece: p, captured: null, promo: null, isEP: false, isCastle: 'Q' });
            }
          }
        } else if (us === 'b' && sq === 4) {
          if ((this.castling & 4) && !this.board[5] && !this.board[6] && this.board[7] === 'r') {
            if (!this.isSquareAttacked(4, 'w') && !this.isSquareAttacked(5, 'w') && !this.isSquareAttacked(6, 'w')) {
              moves.push({ from: 4, to: 6, piece: p, captured: null, promo: null, isEP: false, isCastle: 'k' });
            }
          }
          if ((this.castling & 8) && !this.board[3] && !this.board[2] && !this.board[1] && this.board[0] === 'r') {
            if (!this.isSquareAttacked(4, 'w') && !this.isSquareAttacked(3, 'w') && !this.isSquareAttacked(2, 'w')) {
              moves.push({ from: 4, to: 2, piece: p, captured: null, promo: null, isEP: false, isCastle: 'q' });
            }
          }
        }
      } else {
        const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
        for (let d = 0; d < dirs.length; d++) {
          const dr = dirs[d][0];
          const dc = dirs[d][1];
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const to = (nr << 3) + nc;
            const target = this.board[to];
            if (!target) {
              moves.push({ from: sq, to, piece: p, captured: null, promo: null, isEP: false, isCastle: false });
            } else {
              if (pieceColor(target) === them) {
                moves.push({ from: sq, to, piece: p, captured: target, promo: null, isEP: false, isCastle: false });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      }
    }

    return moves;
  }

  makeMoveFast(move, trackRepetition = false) {
    const us = this.turn;
    const them = oppositeColor(us);

    this.undoStack.push({
      move,
      castling: this.castling,
      ep: this.ep,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      kingSqW: this.kingSq.w,
      kingSqB: this.kingSq.b,
      capturedPiece: move.captured,
      trackRepetition,
    });

    this.board[move.from] = null;
    this.board[move.to] = move.promo || move.piece;

    if (move.isEP) {
      const capSq = us === 'w' ? move.to + 8 : move.to - 8;
      this.board[capSq] = null;
    }

    if (move.isCastle) {
      if (move.to === 62) { this.board[63] = null; this.board[61] = 'R'; }
      else if (move.to === 58) { this.board[56] = null; this.board[59] = 'R'; }
      else if (move.to === 6) { this.board[7] = null; this.board[5] = 'r'; }
      else if (move.to === 2) { this.board[0] = null; this.board[3] = 'r'; }
    }

    if (move.piece === 'K') this.kingSq.w = move.to;
    else if (move.piece === 'k') this.kingSq.b = move.to;

    this.castling &= CASTLE_MASK[move.from] & CASTLE_MASK[move.to];

    if (move.piece.toLowerCase() === 'p' && Math.abs(move.to - move.from) === 16) {
      this.ep = (move.from + move.to) >> 1;
    } else {
      this.ep = -1;
    }

    if (move.piece.toLowerCase() === 'p' || move.captured) {
      this.halfmove = 0;
    } else {
      this.halfmove++;
    }

    if (us === 'b') {
      this.fullmove++;
    }

    this.turn = them;

    if (trackRepetition) {
      const key = this.getPositionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
    }
  }

  unmakeMoveFast() {
    const rec = this.undoStack.pop();
    if (!rec) return null;

    if (rec.trackRepetition) {
      const key = this.getPositionKey();
      const count = this.positionCounts.get(key) || 0;
      if (count <= 1) this.positionCounts.delete(key);
      else this.positionCounts.set(key, count - 1);
    }

    const { move } = rec;
    const prevTurn = oppositeColor(this.turn);
    this.turn = prevTurn;
    this.castling = rec.castling;
    this.ep = rec.ep;
    this.halfmove = rec.halfmove;
    this.fullmove = rec.fullmove;
    this.kingSq.w = rec.kingSqW;
    this.kingSq.b = rec.kingSqB;

    this.board[move.from] = move.piece;
    this.board[move.to] = move.isEP ? null : rec.capturedPiece;

    if (move.isEP) {
      const capSq = prevTurn === 'w' ? move.to + 8 : move.to - 8;
      this.board[capSq] = rec.capturedPiece;
    }

    if (move.isCastle) {
      if (move.to === 62) { this.board[61] = null; this.board[63] = 'R'; }
      else if (move.to === 58) { this.board[59] = null; this.board[56] = 'R'; }
      else if (move.to === 6) { this.board[5] = null; this.board[7] = 'r'; }
      else if (move.to === 2) { this.board[3] = null; this.board[0] = 'r'; }
    }

    return move;
  }

  generateLegalMoves(fromSq = -1) {
    const pseudo = this.generatePseudoLegalMoves();
    const legal = [];
    const us = this.turn;
    const them = oppositeColor(us);

    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      if (fromSq !== -1 && m.from !== fromSq) continue;
      this.makeMoveFast(m, false);
      const kingSafe = !this.isSquareAttacked(this.kingSq[us], them);
      this.unmakeMoveFast();
      if (kingSafe) {
        legal.push(m);
      }
    }
    return legal;
  }

  moveToSAN(move, allLegalMoves = null) {
    if (move.isCastle === 'K' || move.isCastle === 'k') {
      return this._withCheckSuffix(move, 'O-O');
    }
    if (move.isCastle === 'Q' || move.isCastle === 'q') {
      return this._withCheckSuffix(move, 'O-O-O');
    }

    const type = move.piece.toLowerCase();
    const toAlg = sqToAlg(move.to);
    const isCapture = Boolean(move.captured || move.isEP);
    let san = '';

    if (type === 'p') {
      if (isCapture) {
        san += FILES[move.from & 7] + 'x';
      }
      san += toAlg;
      if (move.promo) {
        san += '=' + move.promo.toUpperCase();
      }
    } else {
      san += type.toUpperCase();
      const legal = allLegalMoves || this.generateLegalMoves();
      const ambiguous = legal.filter(
        (m) => m.from !== move.from && m.to === move.to && m.piece === move.piece
      );
      if (ambiguous.length > 0) {
        const fromFile = move.from & 7;
        const fromRank = move.from >> 3;
        const sameFile = ambiguous.some((m) => (m.from & 7) === fromFile);
        const sameRank = ambiguous.some((m) => (m.from >> 3) === fromRank);
        if (!sameFile) {
          san += FILES[fromFile];
        } else if (!sameRank) {
          san += RANKS[fromRank];
        } else {
          san += FILES[fromFile] + RANKS[fromRank];
        }
      }
      if (isCapture) san += 'x';
      san += toAlg;
    }

    return this._withCheckSuffix(move, san);
  }

  _withCheckSuffix(move, baseSan) {
    this.makeMoveFast(move, false);
    const enemyInCheck = this.inCheck(this.turn);
    let suffix = '';
    if (enemyInCheck) {
      const hasReplies = this.generateLegalMoves().length > 0;
      suffix = hasReplies ? '+' : '#';
    }
    this.unmakeMoveFast();
    return baseSan + suffix;
  }

  makeMove(moveOrFrom, toSq = -1, promo = null) {
    const legal = this.generateLegalMoves();
    let chosen = null;

    if (typeof moveOrFrom === 'object' && moveOrFrom !== null) {
      chosen = legal.find(
        (m) =>
          m.from === moveOrFrom.from &&
          m.to === moveOrFrom.to &&
          (m.promo ? m.promo.toLowerCase() : null) === (moveOrFrom.promo ? moveOrFrom.promo.toLowerCase() : null)
      );
    } else if (typeof moveOrFrom === 'string') {
      chosen = this.findMoveFromString(moveOrFrom, legal);
    } else if (typeof moveOrFrom === 'number' && toSq !== -1) {
      chosen = legal.find(
        (m) =>
          m.from === moveOrFrom &&
          m.to === toSq &&
          (!m.promo || (promo ? m.promo.toLowerCase() === promo.toLowerCase() : m.promo.toLowerCase() === 'q'))
      );
    }

    if (!chosen) return null;

    const san = this.moveToSAN(chosen, legal);
    this.makeMoveFast(chosen, true);
    const fenAfter = this.toFEN();
    const record = { move: { ...chosen }, san, fenAfter };
    this.moveLog.push(record);
    return record;
  }

  undoMove() {
    if (this.undoStack.length === 0) return null;
    this.unmakeMoveFast();
    return this.moveLog.pop();
  }

  findMoveFromString(str, legal = null) {
    const moves = legal || this.generateLegalMoves();
    const clean = str.trim();

    // Check UCI format (e.g. e2e4, e7e8q)
    if (/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(clean)) {
      const from = algToSq(clean.slice(0, 2));
      const to = algToSq(clean.slice(2, 4));
      const promo = clean.length === 5 ? clean[4].toLowerCase() : null;
      return moves.find(
        (m) => m.from === from && m.to === to && (m.promo ? m.promo.toLowerCase() : null) === promo
      ) || null;
    }

    // Check SAN format
    const normalized = clean.replace(/[+#!?]+$/g, '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
    for (const m of moves) {
      const san = this.moveToSAN(m, moves).replace(/[+#]+$/g, '');
      if (san === normalized) return m;
    }
    return null;
  }

  isInsufficientMaterial() {
    const pieces = { w: [], b: [] };
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p) continue;
      const type = p.toLowerCase();
      if (type === 'p' || type === 'r' || type === 'q') return false;
      if (type !== 'k') {
        pieces[pieceColor(p)].push({ type, colorSq: ((sq >> 3) + (sq & 7)) & 1 });
      }
    }

    const total = pieces.w.length + pieces.b.length;
    if (total === 0) return true; // K vs K
    if (total === 1) return true; // K+B vs K or K+N vs K
    if (
      pieces.w.length === 1 &&
      pieces.b.length === 1 &&
      pieces.w[0].type === 'b' &&
      pieces.b[0].type === 'b' &&
      pieces.w[0].colorSq === pieces.b[0].colorSq
    ) {
      return true; // K+B vs K+B same color square bishops
    }
    return false;
  }

  isThreefoldRepetition() {
    const key = this.getPositionKey();
    return (this.positionCounts.get(key) || 0) >= 3;
  }

  getGameStatus() {
    const legal = this.generateLegalMoves();
    const inCheck = this.inCheck(this.turn);

    if (legal.length === 0) {
      if (inCheck) {
        const winner = oppositeColor(this.turn);
        return {
          over: true,
          result: winner === 'w' ? '1-0' : '0-1',
          winner,
          reason: 'checkmate',
          message: `Checkmate! ${winner === 'w' ? 'White' : 'Black'} wins`,
        };
      }
      return {
        over: true,
        result: '1/2-1/2',
        winner: null,
        reason: 'stalemate',
        message: 'Draw by stalemate',
      };
    }

    if (this.halfmove >= 100) {
      return {
        over: true,
        result: '1/2-1/2',
        winner: null,
        reason: 'fifty-move',
        message: 'Draw by 50-move rule',
      };
    }

    if (this.isThreefoldRepetition()) {
      return {
        over: true,
        result: '1/2-1/2',
        winner: null,
        reason: 'repetition',
        message: 'Draw by threefold repetition',
      };
    }

    if (this.isInsufficientMaterial()) {
      return {
        over: true,
        result: '1/2-1/2',
        winner: null,
        reason: 'insufficient-material',
        message: 'Draw by insufficient material',
      };
    }

    return {
      over: false,
      result: '*',
      winner: null,
      reason: null,
      inCheck,
      message: inCheck ? `${this.turn === 'w' ? 'White' : 'Black'} is in check` : '',
    };
  }

  getCapturedAndMaterial() {
    const startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const current = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    let whiteMat = 0;
    let blackMat = 0;

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p) continue;
      const t = p.toLowerCase();
      if (t === 'k') continue;
      const col = pieceColor(p);
      current[col][t]++;
      if (col === 'w') whiteMat += PIECE_VALUES[t];
      else blackMat += PIECE_VALUES[t];
    }

    const capturedByWhite = []; // Black pieces missing
    const capturedByBlack = []; // White pieces missing
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const missingB = Math.max(0, startCounts[t] - current.b[t]);
      for (let i = 0; i < missingB; i++) capturedByWhite.push(t);
      const missingW = Math.max(0, startCounts[t] - current.w[t]);
      for (let i = 0; i < missingW; i++) capturedByBlack.push(t.toUpperCase());
    }

    const diffPawns = Math.round((whiteMat - blackMat) / 100);
    return {
      capturedByWhite,
      capturedByBlack,
      advantageWhite: diffPawns > 0 ? diffPawns : 0,
      advantageBlack: diffPawns < 0 ? -diffPawns : 0,
    };
  }

  toPGN(headers = {}) {
    const lines = [];
    const defaultHeaders = {
      Event: 'ChessArena Casual Game',
      Site: 'Localhost',
      Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      White: 'White',
      Black: 'Black',
      Result: this.getGameStatus().result,
      ...headers,
    };
    if (this.initialFen !== START_FEN) {
      defaultHeaders.FEN = this.initialFen;
      defaultHeaders.SetUp = '1';
    }
    for (const [k, v] of Object.entries(defaultHeaders)) {
      lines.push(`[${k} "${v}"]`);
    }
    lines.push('');

    const parts = [];
    // Determine starting move number/turn from initialFen
    const initParts = this.initialFen.split(' ');
    let moveNum = parseInt(initParts[5] || '1', 10);
    let turn = initParts[1] || 'w';

    for (let i = 0; i < this.moveLog.length; i++) {
      const san = this.moveLog[i].san;
      if (turn === 'w') {
        parts.push(`${moveNum}. ${san}`);
        turn = 'b';
      } else {
        if (i === 0) parts.push(`${moveNum}... ${san}`);
        else parts.push(san);
        moveNum++;
        turn = 'w';
      }
    }
    parts.push(defaultHeaders.Result);
    lines.push(parts.join(' '));
    return lines.join('\n');
  }

  loadPGN(pgnText) {
    let startFen = START_FEN;
    const fenMatch = pgnText.match(/\[FEN\s+"([^"]+)"\]/);
    if (fenMatch) {
      startFen = fenMatch[1];
    }

    // Strip headers, comments {..}, ; line comments, recursive variations (..), NAGs ($1)
    let body = pgnText
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/;[^\n]*/g, ' ');

    // Remove parenthesized variations iteratively
    let prev;
    do {
      prev = body;
      body = body.replace(/\([^()]*\)/g, ' ');
    } while (body !== prev);

    const tokens = body
      .replace(/\$\d+/g, ' ')
      .split(/\s+/)
      .filter((t) => t && !/^\d+\.+$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));

    const testEngine = new ChessEngine(startFen);
    for (const tok of tokens) {
      // Strip trailing move number prefix if attached like "1.e4"
      const cleanTok = tok.replace(/^\d+\.+/, '');
      if (!cleanTok) continue;
      const rec = testEngine.makeMove(cleanTok);
      if (!rec) {
        throw new Error(`Invalid PGN move: "${cleanTok}"`);
      }
    }

    this.loadFEN(startFen);
    for (const tok of tokens) {
      const cleanTok = tok.replace(/^\d+\.+/, '');
      if (!cleanTok) continue;
      this.makeMove(cleanTok);
    }
    return this.moveLog.length;
  }

  perft(depth) {
    if (depth === 0) return 1;
    const moves = this.generateLegalMoves();
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (let i = 0; i < moves.length; i++) {
      this.makeMoveFast(moves[i], false);
      nodes += this.perft(depth - 1);
      this.unmakeMoveFast();
    }
    return nodes;
  }
}
