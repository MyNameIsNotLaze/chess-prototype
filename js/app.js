import { ChessEngine, START_FEN, sqToAlg, pieceColor, oppositeColor } from './engine.js';
import { BOTS, chooseBotMove, analyzePosition } from './ai.js';
import { PUZZLES, TEST_PRESETS, FAMOUS_PGN_PRESETS } from './puzzles.js';
import { getPieceSVG } from './pieces.js';
import { soundFX } from './sound.js';

const FILES = 'abcdefgh';
const RANKS = '87654321';

class ChessApp {
  constructor() {
    this.mode = 'play'; // 'play' | 'puzzles' | 'analysis' | 'testlab'
    this.engine = new ChessEngine(START_FEN);
    this.viewPly = 0; // index into moveLog (0 = initial, moveLog.length = live)
    this.flipped = false;
    this.showEvalBar = true;

    // Play settings & state
    this.opponentType = 'bot'; // 'bot' | 'local'
    this.selectedBotId = 'nelson';
    this.timeControlSec = 300;
    this.incrementSec = 0;
    this.colorPref = 'w'; // 'w' | 'b' | 'random'
    this.humanColor = 'w';
    this.gameActive = false;
    this.gameOverState = null; // { title, subtitle }
    this.botThinking = false;
    this.clocks = { w: 300000, b: 300000 };
    this.clockTimer = null;
    this.lastClockTick = null;

    // Puzzles state
    this.puzzleIndex = 0;
    this.puzzleStep = 0;
    this.puzzleStreak = 0;
    this.puzzleSolved = false;
    this.puzzleFailedOnce = false;

    // Analysis state
    this.analysisDepth = 3;
    this.showBestArrow = true;
    this.bestMoveArrow = null; // { from, to }
    this.lastEval = { scoreCp: 0, mateIn: null, san: null };

    // Board interaction state
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.userMarks = new Map(); // sq -> 'red' | 'green' | 'orange'
    this.userArrows = []; // [{ from, to, color }]
    this.pendingPromo = null; // { from, to, color }
    this.dragState = null;
    this.rightDragStart = -1;

    this._cacheDOM();
    this._buildStaticLists();
    this._bindEvents();
    this._startNewPlayGame(false);
    this._syncInspector();
  }

  _cacheDOM() {
    this.boardEl = document.getElementById('chessBoard');
    this.boardWrapper = document.getElementById('boardWrapper');
    this.arrowLayer = document.getElementById('arrowLayer');
    this.promoModal = document.getElementById('promoModal');
    this.promoChoices = document.getElementById('promoChoices');
    this.gameOverBanner = document.getElementById('gameOverBanner');
    this.gameOverTitle = document.getElementById('gameOverTitle');
    this.gameOverSubtitle = document.getElementById('gameOverSubtitle');

    this.evalBarWrap = document.getElementById('evalBarWrap');
    this.evalBlackFill = document.getElementById('evalBlackFill');
    this.evalScoreLabel = document.getElementById('evalScoreLabel');

    this.topAvatar = document.getElementById('topAvatar');
    this.topName = document.getElementById('topName');
    this.topRating = document.getElementById('topRating');
    this.topThinkBadge = document.getElementById('topThinkBadge');
    this.topCaptured = document.getElementById('topCaptured');
    this.topClock = document.getElementById('topClock');

    this.bottomAvatar = document.getElementById('bottomAvatar');
    this.bottomName = document.getElementById('bottomName');
    this.bottomRating = document.getElementById('bottomRating');
    this.bottomCaptured = document.getElementById('bottomCaptured');
    this.bottomClock = document.getElementById('bottomClock');

    this.playStatusBadge = document.getElementById('playStatusBadge');
    this.playMoveList = document.getElementById('playMoveList');
    this.analysisMoveList = document.getElementById('analysisMoveList');
    this.puzzleMoveList = document.getElementById('puzzleMoveList');

    this.fenInput = document.getElementById('fenInput');
    this.pgnInput = document.getElementById('pgnInput');
    this.testInspectorOutput = document.getElementById('testInspectorOutput');
    this.toastEl = document.getElementById('toast');
  }

  _buildStaticLists() {
    // Bots list
    const botList = document.getElementById('botList');
    botList.innerHTML = '';
    for (const bot of Object.values(BOTS)) {
      const btn = document.createElement('button');
      btn.className = `bot-card ${bot.id === this.selectedBotId ? 'active' : ''}`;
      btn.dataset.botId = bot.id;
      btn.innerHTML = `
        <div class="bot-avatar">${bot.avatar}</div>
        <div class="bot-info">
          <div class="bot-title-row">
            <span>${bot.name}</span>
            <span class="rating-pill">${bot.rating}</span>
          </div>
          <div class="bot-desc">${bot.tagline}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.selectedBotId = bot.id;
        botList.querySelectorAll('.bot-card').forEach((el) => {
          el.classList.toggle('active', el.dataset.botId === bot.id);
        });
      });
      botList.appendChild(btn);
    }

    // Test Lab FEN presets
    const presetGrid = document.getElementById('presetPositionsGrid');
    for (const preset of TEST_PRESETS) {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.textContent = preset.name;
      btn.addEventListener('click', () => {
        this._loadCustomFEN(preset.fen);
        this._toast(`Loaded: ${preset.name}`);
      });
      presetGrid.appendChild(btn);
    }

    // Famous PGN presets
    const pgnGrid = document.getElementById('famousPgnGrid');
    for (const item of FAMOUS_PGN_PRESETS) {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.textContent = item.name;
      btn.addEventListener('click', () => {
        this.pgnInput.value = item.pgn;
        this._loadCustomPGN(item.pgn);
      });
      pgnGrid.appendChild(btn);
    }
  }

  _bindEvents() {
    // Sidebar nav
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._switchMode(btn.dataset.mode));
    });

    // Theme & quick toggles
    document.getElementById('themeSelect').addEventListener('change', (e) => {
      document.body.dataset.theme = e.target.value;
    });

    const soundBtn = document.getElementById('toggleSoundBtn');
    soundBtn.addEventListener('click', () => {
      soundFX.enabled = !soundFX.enabled;
      soundBtn.textContent = soundFX.enabled ? '🔊 Sound On' : '🔇 Muted';
    });

    document.getElementById('toggleEvalBtn').addEventListener('click', () => {
      this.showEvalBar = !this.showEvalBar;
      this.evalBarWrap.classList.toggle('hidden', !this.showEvalBar);
    });

    document.getElementById('toggleCoordsBtn').addEventListener('click', () => {
      document.body.classList.toggle('hide-coords');
    });

    document.getElementById('flipBoardSideBtn').addEventListener('click', () => {
      this.flipped = !this.flipped;
      this.render();
    });

    // Play setup controls
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.opponentType = btn.dataset.opponent;
        document.getElementById('botPickerGroup').classList.toggle('hidden', this.opponentType !== 'bot');
        document.getElementById('playAsGroup').classList.toggle('hidden', this.opponentType !== 'bot');
      });
    });

    document.querySelectorAll('#timeControlGrid .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#timeControlGrid .pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.timeControlSec = Number(btn.dataset.time);
        this.incrementSec = Number(btn.dataset.inc);
      });
    });

    document.querySelectorAll('#colorChoiceGrid .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#colorChoiceGrid .pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.colorPref = btn.dataset.color;
      });
    });

    document.getElementById('startGameBtn').addEventListener('click', () => this._startNewPlayGame(true));
    document.getElementById('newGameFocusBtn').addEventListener('click', () => this._startNewPlayGame(true));
    document.getElementById('bannerRematchBtn').addEventListener('click', () => this._startNewPlayGame(true));
    document.getElementById('bannerDismissBtn').addEventListener('click', () => {
      this.gameOverBanner.classList.add('hidden');
    });
    document.getElementById('bannerAnalyzeBtn').addEventListener('click', () => {
      this.gameOverBanner.classList.add('hidden');
      this._switchMode('analysis');
    });

    document.getElementById('resignBtn').addEventListener('click', () => this._handleResign());
    document.getElementById('takebackBtn').addEventListener('click', () => this._handleTakeback());

    // History navigation buttons
    const bindHistoryNav = (firstId, prevId, nextId, lastId) => {
      document.getElementById(firstId).addEventListener('click', () => this._goToPly(0));
      document.getElementById(prevId).addEventListener('click', () => this._goToPly(this.viewPly - 1));
      document.getElementById(nextId).addEventListener('click', () => this._goToPly(this.viewPly + 1));
      document.getElementById(lastId).addEventListener('click', () => this._goToPly(this.engine.moveLog.length));
    };
    bindHistoryNav('btnFirstMove', 'btnPrevMove', 'btnNextMove', 'btnLastMove');
    bindHistoryNav('anFirstBtn', 'anPrevBtn', 'anNextBtn', 'anLastBtn');

    // Keyboard arrow navigation
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') this._goToPly(this.viewPly - 1);
      else if (e.key === 'ArrowRight') this._goToPly(this.viewPly + 1);
      else if (e.key === 'ArrowUp') this._goToPly(0);
      else if (e.key === 'ArrowDown') this._goToPly(this.engine.moveLog.length);
      else if (e.key === 'f' || e.key === 'F') {
        this.flipped = !this.flipped;
        this.render();
      }
    });

    // Puzzles controls
    document.getElementById('puzzleHintBtn').addEventListener('click', () => this._showPuzzleHint());
    document.getElementById('puzzleSolutionBtn').addEventListener('click', () => this._playPuzzleSolution());
    document.getElementById('puzzleRetryBtn').addEventListener('click', () => this._loadPuzzle(this.puzzleIndex));
    document.getElementById('puzzleNextBtn').addEventListener('click', () => {
      this._loadPuzzle((this.puzzleIndex + 1) % PUZZLES.length);
    });

    // Analysis controls
    document.getElementById('analysisDepthSelect').addEventListener('change', (e) => {
      this.analysisDepth = Number(e.target.value);
      this._runLiveAnalysis();
    });
    document.getElementById('showBestArrowCheck').addEventListener('change', (e) => {
      this.showBestArrow = e.target.checked;
      this._renderArrows();
    });
    document.getElementById('analysisResetBtn').addEventListener('click', () => {
      this.engine.loadFEN(START_FEN);
      this.viewPly = 0;
      this.selectedSq = -1;
      this.legalForSelected = [];
      this.render();
      this._runLiveAnalysis();
    });

    // Test Lab controls
    document.getElementById('loadFenBtn').addEventListener('click', () => {
      this._loadCustomFEN(this.fenInput.value);
    });
    document.getElementById('copyFenBtn').addEventListener('click', () => {
      this._copyText(this._getDisplayEngine().toFEN(), 'FEN copied');
    });
    document.getElementById('loadPgnBtn').addEventListener('click', () => {
      this._loadCustomPGN(this.pgnInput.value);
    });
    document.getElementById('exportPgnBtn').addEventListener('click', () => {
      this.pgnInput.value = this.engine.toPGN();
      this._toast('Exported current game to PGN box');
    });
    document.getElementById('copyPgnBtn').addEventListener('click', () => {
      const text = this.pgnInput.value.trim() || this.engine.toPGN();
      this._copyText(text, 'PGN copied');
    });
    document.getElementById('runPerftBtn').addEventListener('click', () => this._runPerftInspector());

    // Board pointer events (drag/drop + right-click arrows)
    this.boardEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this.boardEl.addEventListener('pointerdown', (e) => this._onBoardPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onWindowPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onWindowPointerUp(e));
  }

  _switchMode(newMode) {
    this.mode = newMode;
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === newMode);
    });
    document.querySelectorAll('.panel-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `panel-${newMode}`);
    });

    this.selectedSq = -1;
    this.legalForSelected = [];
    this.userMarks.clear();
    this.userArrows = [];
    this.bestMoveArrow = null;
    this.gameOverBanner.classList.add('hidden');

    if (newMode === 'puzzles') {
      this._stopClock();
      this._loadPuzzle(this.puzzleIndex);
    } else if (newMode === 'analysis') {
      this._stopClock();
      this.render();
      this._runLiveAnalysis();
    } else if (newMode === 'testlab') {
      this._stopClock();
      this.render();
      this._syncInspector();
    } else {
      this.render();
      if (this.gameActive && this.timeControlSec > 0) this._startClock();
    }
  }

  _startNewPlayGame(autoStartBot = true) {
    this._stopClock();
    this.engine = new ChessEngine(START_FEN);
    this.viewPly = 0;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.userMarks.clear();
    this.userArrows = [];
    this.bestMoveArrow = null;
    this.gameOverState = null;
    this.gameOverBanner.classList.add('hidden');
    this.botThinking = false;

    if (this.opponentType === 'bot') {
      if (this.colorPref === 'random') {
        this.humanColor = Math.random() < 0.5 ? 'w' : 'b';
      } else {
        this.humanColor = this.colorPref;
      }
      this.flipped = this.humanColor === 'b';
    } else {
      this.humanColor = 'w';
      this.flipped = false;
    }

    const baseMs = this.timeControlSec * 1000;
    this.clocks = { w: baseMs, b: baseMs };
    this.gameActive = true;
    this.playStatusBadge.textContent = 'In Progress';
    this.playStatusBadge.className = 'status-pill green';

    if (this.timeControlSec > 0) {
      this._startClock();
    }

    this.render();
    this._updateEvalBar(0, null);

    if (autoStartBot && this.opponentType === 'bot' && this.engine.turn !== this.humanColor) {
      this._triggerBotTurn();
    }
  }

  _getDisplayEngine() {
    if (this.viewPly >= this.engine.moveLog.length) {
      return this.engine;
    }
    const fen = this.viewPly === 0 ? this.engine.initialFen : this.engine.moveLog[this.viewPly - 1].fenAfter;
    const temp = new ChessEngine(fen);
    temp.moveLog = this.engine.moveLog.slice(0, this.viewPly);
    return temp;
  }

  _canInteractWithBoard() {
    if (this.pendingPromo) return false;
    if (this.viewPly < this.engine.moveLog.length && this.mode !== 'analysis') return false;

    if (this.mode === 'play') {
      if (!this.gameActive || this.botThinking) return false;
      if (this.opponentType === 'bot' && this.engine.turn !== this.humanColor) return false;
      return true;
    }
    if (this.mode === 'puzzles') {
      return !this.puzzleSolved;
    }
    return true; // analysis & testlab allow moving both sides
  }

  _visualToSquare(clientX, clientY) {
    const rect = this.boardEl.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return -1;
    }
    const vc = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const vr = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (vc < 0 || vc > 7 || vr < 0 || vr > 7) return -1;
    const r = this.flipped ? 7 - vr : vr;
    const c = this.flipped ? 7 - vc : vc;
    return (r << 3) + c;
  }

  _squareToVisualCenter(sq) {
    const r = sq >> 3;
    const c = sq & 7;
    const vr = this.flipped ? 7 - r : r;
    const vc = this.flipped ? 7 - c : c;
    return { x: vc * 100 + 50, y: vr * 100 + 50 };
  }

  _onBoardPointerDown(e) {
    const sq = this._visualToSquare(e.clientX, e.clientY);
    if (sq === -1) return;

    // Right click: start arrow or mark
    if (e.button === 2) {
      this.rightDragStart = sq;
      return;
    }
    if (e.button !== 0) return;

    // Left click clears annotation marks/arrows
    if (this.userMarks.size > 0 || this.userArrows.length > 0) {
      this.userMarks.clear();
      this.userArrows = [];
      this.render();
    }

    if (!this._canInteractWithBoard()) return;

    const displayEngine = this._getDisplayEngine();
    const clickedPiece = displayEngine.board[sq];

    // If clicking a legal target for currently selected piece, execute move immediately
    if (this.selectedSq !== -1) {
      const targetMoves = this.legalForSelected.filter((m) => m.to === sq);
      if (targetMoves.length > 0) {
        this._attemptUserMove(this.selectedSq, sq);
        return;
      }
    }

    // Select own piece to move
    if (clickedPiece && pieceColor(clickedPiece) === displayEngine.turn) {
      this.selectedSq = sq;
      this.legalForSelected = displayEngine.generateLegalMoves(sq);
      this.render();

      // Begin potential drag
      const sqEl = this.boardEl.querySelector(`[data-sq="${sq}"]`);
      const pieceEl = sqEl ? sqEl.querySelector('.piece-wrap') : null;
      const rect = this.boardEl.getBoundingClientRect();
      const sqSize = rect.width / 8;

      this.dragState = {
        fromSq: sq,
        piece: clickedPiece,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        ghost: null,
        sourceEl: pieceEl,
        sqSize,
      };
    } else {
      this.selectedSq = -1;
      this.legalForSelected = [];
      this.render();
    }
  }

  _onWindowPointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;

    if (!this.dragState.active && Math.hypot(dx, dy) > 6) {
      this.dragState.active = true;
      if (this.dragState.sourceEl) {
        this.dragState.sourceEl.classList.add('dragging-source');
      }
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.style.width = `${this.dragState.sqSize * 0.92}px`;
      ghost.style.height = `${this.dragState.sqSize * 0.92}px`;
      ghost.innerHTML = getPieceSVG(this.dragState.piece);
      document.body.appendChild(ghost);
      this.dragState.ghost = ghost;
    }

    if (this.dragState.active && this.dragState.ghost) {
      this.dragState.ghost.style.left = `${e.clientX}px`;
      this.dragState.ghost.style.top = `${e.clientY}px`;

      const hoverSq = this._visualToSquare(e.clientX, e.clientY);
      this.boardEl.querySelectorAll('.square.hover-target').forEach((el) => el.classList.remove('hover-target'));
      if (hoverSq !== -1 && this.legalForSelected.some((m) => m.to === hoverSq)) {
        const el = this.boardEl.querySelector(`[data-sq="${hoverSq}"]`);
        if (el) el.classList.add('hover-target');
      }
    }
  }

  _onWindowPointerUp(e) {
    // Handle right-click mark / arrow completion
    if (e.button === 2 && this.rightDragStart !== -1) {
      const endSq = this._visualToSquare(e.clientX, e.clientY);
      const startSq = this.rightDragStart;
      this.rightDragStart = -1;
      if (endSq === -1) return;

      if (endSq === startSq) {
        const cur = this.userMarks.get(endSq);
        const order = [undefined, 'red', 'green', 'orange'];
        const next = order[(order.indexOf(cur) + 1) % order.length];
        if (next) this.userMarks.set(endSq, next);
        else this.userMarks.delete(endSq);
      } else {
        const idx = this.userArrows.findIndex((a) => a.from === startSq && a.to === endSq);
        if (idx >= 0) {
          this.userArrows.splice(idx, 1);
        } else {
          this.userArrows.push({ from: startSq, to: endSq, color: 'rgba(255, 170, 0, 0.85)' });
        }
      }
      this.render();
      return;
    }

    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;

    if (ds.ghost) ds.ghost.remove();
    if (ds.sourceEl) ds.sourceEl.classList.remove('dragging-source');
    this.boardEl.querySelectorAll('.square.hover-target').forEach((el) => el.classList.remove('hover-target'));

    if (ds.active) {
      const dropSq = this._visualToSquare(e.clientX, e.clientY);
      if (dropSq !== -1 && dropSq !== ds.fromSq) {
        const isLegal = this.legalForSelected.some((m) => m.to === dropSq);
        if (isLegal) {
          this._attemptUserMove(ds.fromSq, dropSq);
        } else {
          this.selectedSq = -1;
          this.legalForSelected = [];
          this.render();
        }
      }
    }
  }

  _attemptUserMove(fromSq, toSq) {
    const displayEngine = this._getDisplayEngine();
    const matching = displayEngine.generateLegalMoves(fromSq).filter((m) => m.to === toSq);
    if (matching.length === 0) return;

    // Check if promotion choice is needed
    if (matching.some((m) => m.promo)) {
      this._openPromotionModal(fromSq, toSq, displayEngine.turn);
      return;
    }

    this._commitMove(fromSq, toSq, null);
  }

  _openPromotionModal(fromSq, toSq, color) {
    this.pendingPromo = { fromSq, toSq, color };
    const pieces = color === 'w' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
    this.promoChoices.innerHTML = '';
    for (const p of pieces) {
      const btn = document.createElement('button');
      btn.className = 'promo-choice-btn';
      btn.innerHTML = getPieceSVG(p);
      btn.addEventListener('click', () => {
        const { fromSq: f, toSq: t } = this.pendingPromo;
        this.pendingPromo = null;
        this.promoModal.classList.add('hidden');
        this._commitMove(f, t, p.toLowerCase());
      });
      this.promoChoices.appendChild(btn);
    }
    this.promoModal.classList.remove('hidden');
  }

  _commitMove(fromSq, toSq, promo) {
    // In analysis mode, if viewing an earlier ply, branch from that position
    if (this.mode === 'analysis' && this.viewPly < this.engine.moveLog.length) {
      const targetPly = this.viewPly;
      while (this.engine.moveLog.length > targetPly) {
        this.engine.undoMove();
      }
    }

    const record = this.engine.makeMove(fromSq, toSq, promo);
    if (!record) return;

    this.selectedSq = -1;
    this.legalForSelected = [];
    this.viewPly = this.engine.moveLog.length;
    this._playMoveSound(record);

    if (this.mode === 'play') {
      // Increment clock for player who just moved
      const justMovedColor = oppositeColor(this.engine.turn);
      if (this.timeControlSec > 0 && this.incrementSec > 0) {
        this.clocks[justMovedColor] += this.incrementSec * 1000;
      }

      this.render();
      this._checkPlayGameOver();

      // Update light eval bar in background
      this._updateLightEval();

      if (this.gameActive && this.opponentType === 'bot' && this.engine.turn !== this.humanColor) {
        this._triggerBotTurn();
      }
    } else if (this.mode === 'puzzles') {
      this.render();
      this._evaluatePuzzleMove(record);
    } else if (this.mode === 'analysis') {
      this.render();
      this._runLiveAnalysis();
    } else if (this.mode === 'testlab') {
      this.render();
      this._syncInspector();
    }
  }

  _playMoveSound(record) {
    const status = this.engine.getGameStatus();
    if (status.over) {
      soundFX.playGameEnd();
      return;
    }
    if (status.inCheck) {
      soundFX.playCheck();
      return;
    }
    if (record.move.promo) {
      soundFX.playPromote();
      return;
    }
    if (record.move.isCastle) {
      soundFX.playCastle();
      return;
    }
    if (record.move.captured) {
      soundFX.playCapture();
      return;
    }
    soundFX.playMove();
  }

  _triggerBotTurn() {
    if (!this.gameActive || this.botThinking) return;
    this.botThinking = true;
    this.topThinkBadge.classList.remove('hidden');

    setTimeout(() => {
      if (!this.gameActive || this.mode !== 'play') {
        this.botThinking = false;
        this.topThinkBadge.classList.add('hidden');
        return;
      }
      const res = chooseBotMove(this.engine, this.selectedBotId);
      this.botThinking = false;
      this.topThinkBadge.classList.add('hidden');

      if (!res || !res.move) {
        this._checkPlayGameOver();
        return;
      }

      const promo = res.move.promo ? res.move.promo.toLowerCase() : null;
      const record = this.engine.makeMove(res.move.from, res.move.to, promo);
      if (record) {
        const justMovedColor = oppositeColor(this.engine.turn);
        if (this.timeControlSec > 0 && this.incrementSec > 0) {
          this.clocks[justMovedColor] += this.incrementSec * 1000;
        }
        this.viewPly = this.engine.moveLog.length;
        this._playMoveSound(record);
        this.render();
        this._updateEvalBar(res.scoreCp, res.mateIn);
        this._checkPlayGameOver();
      }
    }, 240);
  }

  _checkPlayGameOver() {
    const status = this.engine.getGameStatus();
    if (!status.over) return false;

    this.gameActive = false;
    this._stopClock();

    let title = 'Game Drawn';
    if (status.reason === 'checkmate') {
      title = status.winner === 'w' ? 'White Wins!' : 'Black Wins!';
    }
    this._showGameOver(title, status.message);
    return true;
  }

  _showGameOver(title, subtitle) {
    this.gameOverState = { title, subtitle };
    this.gameOverTitle.textContent = title;
    this.gameOverSubtitle.textContent = subtitle;
    this.gameOverBanner.classList.remove('hidden');
    this.playStatusBadge.textContent = title;
    this.playStatusBadge.className = 'status-pill';
  }

  _handleResign() {
    if (this.mode !== 'play' || !this.gameActive) return;
    this.gameActive = false;
    this._stopClock();
    soundFX.playGameEnd();
    const loser = this.opponentType === 'bot' ? this.humanColor : this.engine.turn;
    const winnerName = loser === 'w' ? 'Black' : 'White';
    this._showGameOver(`${winnerName} Wins!`, `${loser === 'w' ? 'White' : 'Black'} resigned`);
  }

  _handleTakeback() {
    if (this.mode !== 'play' || this.botThinking || this.engine.moveLog.length === 0) return;
    if (!this.gameActive) return;

    if (this.opponentType === 'bot') {
      if (this.engine.moveLog.length >= 2) {
        this.engine.undoMove();
        this.engine.undoMove();
      } else if (this.humanColor === 'w' && this.engine.turn === 'b') {
        this.engine.undoMove();
      }
    } else {
      this.engine.undoMove();
    }
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.viewPly = this.engine.moveLog.length;
    this.render();
    this._updateLightEval();
  }

  _goToPly(ply) {
    const clamped = Math.max(0, Math.min(this.engine.moveLog.length, ply));
    this.viewPly = clamped;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.render();
    if (this.mode === 'analysis') {
      this._runLiveAnalysis();
    } else if (this.mode === 'testlab') {
      this._syncInspector();
    }
  }

  // Clocks
  _startClock() {
    this._stopClock();
    if (this.timeControlSec <= 0) return;
    this.lastClockTick = Date.now();
    this.clockTimer = setInterval(() => {
      if (!this.gameActive || this.mode !== 'play') return;
      const now = Date.now();
      const dt = now - this.lastClockTick;
      this.lastClockTick = now;

      const activeColor = this.engine.turn;
      this.clocks[activeColor] = Math.max(0, this.clocks[activeColor] - dt);
      this._renderClocks();

      if (this.clocks[activeColor] <= 0) {
        this.gameActive = false;
        this._stopClock();
        soundFX.playGameEnd();
        const winner = oppositeColor(activeColor);
        this._showGameOver(
          `${winner === 'w' ? 'White' : 'Black'} Wins!`,
          `${activeColor === 'w' ? 'White' : 'Black'} ran out of time`
        );
      }
    }, 100);
  }

  _stopClock() {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  _formatClock(ms) {
    if (this.timeControlSec <= 0 || this.mode !== 'play') return '∞';
    const totalSec = Math.ceil(ms / 1000);
    if (ms < 10000 && ms > 0) {
      return (ms / 1000).toFixed(1) + 's';
    }
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  // Puzzles
  _loadPuzzle(idx) {
    this.puzzleIndex = idx;
    this.puzzleStep = 0;
    this.puzzleSolved = false;
    this.puzzleFailedOnce = false;
    const puz = PUZZLES[idx];

    this.engine = new ChessEngine(puz.fen);
    this.viewPly = 0;
    this.flipped = this.engine.turn === 'b';
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.bestMoveArrow = null;

    document.getElementById('puzzleTitle').textContent = puz.title;
    document.getElementById('puzzleRating').textContent = puz.rating;
    document.getElementById('puzzleProgress').textContent = `${idx + 1} / ${PUZZLES.length}`;
    document.getElementById('puzzleStreakBadge').textContent = `🔥 Streak: ${this.puzzleStreak}`;

    const themesEl = document.getElementById('puzzleThemes');
    themesEl.innerHTML = puz.themes.map((t) => `<span class="theme-tag">${t}</span>`).join('');

    const statusBox = document.getElementById('puzzleStatusBox');
    statusBox.className = 'callout info';
    statusBox.textContent = `${this.engine.turn === 'w' ? 'White' : 'Black'} to move — find the best move!`;

    const hintBox = document.getElementById('puzzleHintBox');
    hintBox.classList.add('hidden');
    hintBox.textContent = '';

    this.render();
    this._updateLightEval();
  }

  _evaluatePuzzleMove(record) {
    const puz = PUZZLES[this.puzzleIndex];
    const expected = puz.solution[this.puzzleStep];
    const playedUci = sqToAlg(record.move.from) + sqToAlg(record.move.to) + (record.move.promo ? record.move.promo.toLowerCase() : '');
    const statusBox = document.getElementById('puzzleStatusBox');

    if (playedUci === expected) {
      this.puzzleStep++;
      if (this.puzzleStep >= puz.solution.length) {
        this.puzzleSolved = true;
        if (!this.puzzleFailedOnce) this.puzzleStreak++;
        document.getElementById('puzzleStreakBadge').textContent = `🔥 Streak: ${this.puzzleStreak}`;
        statusBox.className = 'callout success';
        statusBox.textContent = '✓ Puzzle Solved! Great find.';
        soundFX.playPromote();
      } else {
        statusBox.className = 'callout success';
        statusBox.textContent = '✓ Good move! Keep going…';
        // Play opponent reply automatically
        const replyUci = puz.solution[this.puzzleStep];
        setTimeout(() => {
          if (this.mode !== 'puzzles' || this.puzzleSolved) return;
          const replyRec = this.engine.makeMove(replyUci);
          if (replyRec) {
            this.puzzleStep++;
            this.viewPly = this.engine.moveLog.length;
            this._playMoveSound(replyRec);
            this.render();
            statusBox.className = 'callout info';
            statusBox.textContent = `Your turn (${this.engine.turn === 'w' ? 'White' : 'Black'} to move)`;
          }
        }, 380);
      }
    } else {
      this.puzzleFailedOnce = true;
      this.puzzleStreak = 0;
      document.getElementById('puzzleStreakBadge').textContent = `🔥 Streak: 0`;
      statusBox.className = 'callout error';
      statusBox.textContent = '✗ Not the best move — try again!';
      soundFX.playError();
      setTimeout(() => {
        if (this.mode !== 'puzzles') return;
        this.engine.undoMove();
        this.viewPly = this.engine.moveLog.length;
        this.render();
      }, 450);
    }
  }

  _showPuzzleHint() {
    const puz = PUZZLES[this.puzzleIndex];
    const hintBox = document.getElementById('puzzleHintBox');
    hintBox.textContent = `💡 ${puz.hint}`;
    hintBox.classList.remove('hidden');

    const nextUci = puz.solution[this.puzzleStep];
    if (nextUci) {
      const m = this.engine.findMoveFromString(nextUci);
      if (m) {
        this.userMarks.clear();
        this.userMarks.set(m.from, 'green');
        this.render();
      }
    }
  }

  _playPuzzleSolution() {
    if (this.puzzleSolved) return;
    const puz = PUZZLES[this.puzzleIndex];
    this.puzzleFailedOnce = true;
    this.puzzleStreak = 0;
    document.getElementById('puzzleStreakBadge').textContent = `🔥 Streak: 0`;

    const stepNext = () => {
      if (this.mode !== 'puzzles' || this.puzzleStep >= puz.solution.length) {
        this.puzzleSolved = true;
        const statusBox = document.getElementById('puzzleStatusBox');
        statusBox.className = 'callout info';
        statusBox.textContent = 'Solution shown. Click Next for a new puzzle.';
        return;
      }
      const rec = this.engine.makeMove(puz.solution[this.puzzleStep]);
      if (rec) {
        this.puzzleStep++;
        this.viewPly = this.engine.moveLog.length;
        this._playMoveSound(rec);
        this.render();
        setTimeout(stepNext, 500);
      }
    };
    stepNext();
  }

  // Analysis
  _runLiveAnalysis() {
    const displayEngine = this._getDisplayEngine();
    const badge = document.getElementById('analysisEvalBadge');
    const bestEl = document.getElementById('analysisBestMove');
    bestEl.textContent = 'Calculating…';

    setTimeout(() => {
      const res = analyzePosition(displayEngine, this.analysisDepth);
      this.lastEval = res;
      this._updateEvalBar(res.scoreCp, res.mateIn);

      let evalText = '0.00';
      if (res.mateIn !== null) {
        evalText = res.mateIn === 0 ? 'Mate' : `${res.mateIn > 0 ? '+' : '-'}M${Math.abs(res.mateIn)}`;
      } else {
        const pawns = res.scoreCp / 100;
        evalText = `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
      }
      badge.textContent = evalText;
      bestEl.textContent = res.san ? `${res.san} (${res.nodes.toLocaleString()} nodes)` : 'Game Over';

      if (res.move) {
        this.bestMoveArrow = { from: res.move.from, to: res.move.to };
      } else {
        this.bestMoveArrow = null;
      }
      this._renderArrows();
    }, 20);
  }

  _updateLightEval() {
    setTimeout(() => {
      const res = analyzePosition(this._getDisplayEngine(), 2);
      this._updateEvalBar(res.scoreCp, res.mateIn);
    }, 20);
  }

  _updateEvalBar(scoreCp, mateIn) {
    let whitePct;
    let label;
    let blackFav;

    if (mateIn !== null && mateIn !== 0) {
      whitePct = mateIn > 0 ? 100 : 0;
      label = `M${Math.abs(mateIn)}`;
      blackFav = mateIn < 0;
    } else if (mateIn === 0) {
      whitePct = scoreCp >= 0 ? 100 : 0;
      label = '#';
      blackFav = scoreCp < 0;
    } else {
      const clamped = Math.max(-1200, Math.min(1200, scoreCp));
      const winProb = 1 / (1 + Math.exp(-0.004 * clamped));
      whitePct = Math.round(winProb * 100);
      const pawns = Math.abs(scoreCp / 100).toFixed(1);
      label = scoreCp === 0 ? '0.0' : pawns;
      blackFav = scoreCp < -25;
    }

    const blackPct = 100 - whitePct;
    this.evalBlackFill.style.height = `${blackPct}%`;
    this.evalScoreLabel.textContent = label;
    this.evalScoreLabel.classList.toggle('black-fav', blackFav);
  }

  // Test Lab
  _loadCustomFEN(fen) {
    try {
      this.engine.loadFEN(fen);
      this.viewPly = 0;
      this.selectedSq = -1;
      this.legalForSelected = [];
      this.userMarks.clear();
      this.userArrows = [];
      this.bestMoveArrow = null;
      this.render();
      this._syncInspector();
      this._updateLightEval();
    } catch (err) {
      this._toast(`FEN Error: ${err.message}`);
    }
  }

  _loadCustomPGN(pgn) {
    try {
      const count = this.engine.loadPGN(pgn);
      this.viewPly = count;
      this.selectedSq = -1;
      this.legalForSelected = [];
      this.render();
      this._syncInspector();
      this._updateLightEval();
      this._toast(`Loaded PGN (${count} half-moves)`);
    } catch (err) {
      this._toast(`PGN Error: ${err.message}`);
    }
  }

  _syncInspector() {
    const eng = this._getDisplayEngine();
    this.fenInput.value = eng.toFEN();
    const legal = eng.generateLegalMoves();
    const sans = legal.map((m) => eng.moveToSAN(m, legal));
    const status = eng.getGameStatus();

    this.testInspectorOutput.innerHTML = [
      `<strong>Turn:</strong> ${eng.turn === 'w' ? 'White' : 'Black'} | <strong>Halfmove:</strong> ${eng.halfmove} | <strong>Fullmove:</strong> ${eng.fullmove}`,
      `<strong>In Check:</strong> ${eng.inCheck() ? 'Yes' : 'No'} | <strong>Status:</strong> ${status.over ? status.message : 'Ongoing'}`,
      `<strong>Legal Moves (${legal.length}):</strong> ${sans.join(', ') || 'None'}`,
    ].join('<br>');
  }

  _runPerftInspector() {
    const eng = this._getDisplayEngine().clone();
    const lines = [];
    for (let d = 1; d <= 3; d++) {
      const t0 = performance.now();
      const nodes = eng.perft(d);
      const dt = (performance.now() - t0).toFixed(1);
      lines.push(`perft(${d}) = <strong>${nodes.toLocaleString()}</strong> nodes (${dt} ms)`);
    }
    this._syncInspector();
    this.testInspectorOutput.innerHTML += `<hr style="border-color:rgba(255,255,255,0.1);margin:6px 0;">${lines.join('<br>')}`;
  }

  // Rendering
  render() {
    this._renderBoard();
    this._renderArrows();
    this._renderPlayerBars();
    this._renderClocks();
    this._renderMoveList();
    if (this.mode === 'testlab') {
      this.fenInput.value = this._getDisplayEngine().toFEN();
    }
  }

  _renderBoard() {
    const eng = this._getDisplayEngine();
    const lastEntry = this.viewPly > 0 ? this.engine.moveLog[this.viewPly - 1] : null;
    const inCheck = eng.inCheck(eng.turn);
    const checkedKingSq = inCheck ? eng.kingSq[eng.turn] : -1;

    const legalTargets = new Map();
    for (const m of this.legalForSelected) {
      legalTargets.set(m.to, m);
    }

    this.boardEl.innerHTML = '';

    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = this.flipped ? 7 - vr : vr;
        const c = this.flipped ? 7 - vc : vc;
        const sq = (r << 3) + c;
        const isLight = (r + c) % 2 === 0;

        const sqEl = document.createElement('div');
        sqEl.className = `square ${isLight ? 'light' : 'dark'}`;
        sqEl.dataset.sq = sq;

        if (lastEntry) {
          if (lastEntry.move.from === sq) sqEl.classList.add('last-from');
          if (lastEntry.move.to === sq) sqEl.classList.add('last-to');
        }
        if (this.selectedSq === sq) sqEl.classList.add('selected');
        if (checkedKingSq === sq) sqEl.classList.add('in-check');

        const mark = this.userMarks.get(sq);
        if (mark) sqEl.classList.add(`marked-${mark}`);

        // Coordinates on visual edges
        if (vc === 0) {
          const rankEl = document.createElement('span');
          rankEl.className = 'coord coord-rank';
          rankEl.textContent = RANKS[r];
          sqEl.appendChild(rankEl);
        }
        if (vr === 7) {
          const fileEl = document.createElement('span');
          fileEl.className = 'coord coord-file';
          fileEl.textContent = FILES[c];
          sqEl.appendChild(fileEl);
        }

        const piece = eng.board[sq];
        if (piece) {
          const pw = document.createElement('div');
          pw.className = 'piece-wrap';
          pw.innerHTML = getPieceSVG(piece);
          sqEl.appendChild(pw);
        }

        if (legalTargets.has(sq)) {
          const indicator = document.createElement('div');
          indicator.className = piece ? 'legal-capture' : 'legal-dot';
          sqEl.appendChild(indicator);
        }

        this.boardEl.appendChild(sqEl);
      }
    }
  }

  _renderArrows() {
    const arrows = [...this.userArrows];
    if (this.mode === 'analysis' && this.showBestArrow && this.bestMoveArrow) {
      arrows.push({
        from: this.bestMoveArrow.from,
        to: this.bestMoveArrow.to,
        color: 'rgba(129, 182, 76, 0.85)',
      });
    }

    if (arrows.length === 0) {
      this.arrowLayer.innerHTML = '';
      return;
    }

    let svg = `
      <defs>
        <marker id="arrowhead-orange" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
          <polygon points="0 0, 4 2, 0 4" fill="rgba(255, 170, 0, 0.88)" />
        </marker>
        <marker id="arrowhead-green" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
          <polygon points="0 0, 4 2, 0 4" fill="rgba(129, 182, 76, 0.9)" />
        </marker>
      </defs>
    `;

    for (const a of arrows) {
      const p1 = this._squareToVisualCenter(a.from);
      const p2 = this._squareToVisualCenter(a.to);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      // Shorten endpoint slightly so arrowhead sits cleanly inside target square
      const endX = p2.x - (dx / len) * 18;
      const endY = p2.y - (dy / len) * 18;
      const isGreen = a.color.includes('129');
      svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${endX}" y2="${endY}" stroke="${a.color}" stroke-width="14" stroke-linecap="round" marker-end="url(#${isGreen ? 'arrowhead-green' : 'arrowhead-orange'})" />`;
    }

    this.arrowLayer.innerHTML = svg;
  }

  _renderPlayerBars() {
    const eng = this._getDisplayEngine();
    const mat = eng.getCapturedAndMaterial();
    const bottomColor = this.flipped ? 'b' : 'w';
    const topColor = oppositeColor(bottomColor);

    const describePlayer = (color) => {
      if (this.mode === 'play' && this.opponentType === 'bot') {
        const bot = BOTS[this.selectedBotId] || BOTS.nelson;
        if (color === this.humanColor) {
          return { name: 'You', rating: '1200', avatar: 'Y', isYou: true };
        }
        return { name: bot.name, rating: bot.rating, avatar: bot.avatar, isYou: false };
      }
      return {
        name: color === 'w' ? 'White' : 'Black',
        rating: color === 'w' ? '1200' : '1200',
        avatar: color === 'w' ? '♔' : '♚',
        isYou: color === 'w',
      };
    };

    const topInfo = describePlayer(topColor);
    const botInfo = describePlayer(bottomColor);

    this.topAvatar.textContent = topInfo.avatar;
    this.topAvatar.classList.toggle('avatar-you', topInfo.isYou);
    this.topName.textContent = topInfo.name;
    this.topRating.textContent = topInfo.rating;

    this.bottomAvatar.textContent = botInfo.avatar;
    this.bottomAvatar.classList.toggle('avatar-you', botInfo.isYou);
    this.bottomName.textContent = botInfo.name;
    this.bottomRating.textContent = botInfo.rating;

    const renderCaptured = (el, color) => {
      const list = color === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
      const adv = color === 'w' ? mat.advantageWhite : mat.advantageBlack;
      let html = list.map((p) => `<span class="captured-mini">${getPieceSVG(p)}</span>`).join('');
      if (adv > 0) html += `<span class="material-adv">+${adv}</span>`;
      el.innerHTML = html;
    };

    renderCaptured(this.topCaptured, topColor);
    renderCaptured(this.bottomCaptured, bottomColor);
  }

  _renderClocks() {
    const bottomColor = this.flipped ? 'b' : 'w';
    const topColor = oppositeColor(bottomColor);
    const activeTurn = this.engine.turn;

    this.topClock.textContent = this._formatClock(this.clocks[topColor]);
    this.bottomClock.textContent = this._formatClock(this.clocks[bottomColor]);

    const showActive = this.mode === 'play' && this.gameActive;
    this.topClock.className = `clock-box ${topColor === 'b' ? 'black-clock' : ''} ${showActive && activeTurn === topColor ? 'active' : ''} ${this.timeControlSec > 0 && this.clocks[topColor] < 15000 ? 'low-time' : ''}`;
    this.bottomClock.className = `clock-box ${bottomColor === 'b' ? 'black-clock' : ''} ${showActive && activeTurn === bottomColor ? 'active' : ''} ${this.timeControlSec > 0 && this.clocks[bottomColor] < 15000 ? 'low-time' : ''}`;
  }

  _renderMoveList() {
    const container =
      this.mode === 'analysis'
        ? this.analysisMoveList
        : this.mode === 'puzzles'
        ? this.puzzleMoveList
        : this.playMoveList;

    const log = this.engine.moveLog;
    if (log.length === 0) {
      container.innerHTML = `<div class="muted" style="padding:10px;text-align:center;">No moves yet</div>`;
      return;
    }

    const initParts = this.engine.initialFen.split(' ');
    let moveNum = parseInt(initParts[5] || '1', 10);
    let startsBlack = initParts[1] === 'b';

    const rows = [];
    let i = 0;

    if (startsBlack && log.length > 0) {
      rows.push({
        num: moveNum++,
        w: null,
        b: { san: log[0].san, ply: 1 },
      });
      i = 1;
    }

    while (i < log.length) {
      const wEntry = { san: log[i].san, ply: i + 1 };
      const bEntry = i + 1 < log.length ? { san: log[i + 1].san, ply: i + 2 } : null;
      rows.push({ num: moveNum++, w: wEntry, b: bEntry });
      i += 2;
    }

    container.innerHTML = '';
    for (const r of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'move-row';

      const numEl = document.createElement('span');
      numEl.className = 'move-num';
      numEl.textContent = `${r.num}.`;
      rowEl.appendChild(numEl);

      const makeCell = (cell) => {
        const el = document.createElement('span');
        if (!cell) {
          el.className = 'move-cell';
          return el;
        }
        el.className = `move-cell ${this.viewPly === cell.ply ? 'active' : ''}`;
        el.textContent = cell.san;
        el.addEventListener('click', () => this._goToPly(cell.ply));
        return el;
      };

      rowEl.appendChild(makeCell(r.w));
      rowEl.appendChild(makeCell(r.b));
      container.appendChild(rowEl);
    }

    container.scrollTop = container.scrollHeight;
  }

  _copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => this._toast(okMsg)).catch(() => this._toast('Copy failed'));
    } else {
      this._toast('Clipboard unavailable');
    }
  }

  _toast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.add('hidden'), 2400);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.chessApp = new ChessApp();
});
