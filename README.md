# ChessArena ♟

An open-source, zero-dependency **Chess.com-inspired web prototype** built with vanilla HTML, CSS, and modular ES6 JavaScript. Designed as a clean, hackable starting point for anyone building a chess site, bot arena, or tactical trainer.

> **GitHub Pages Ready:** Because the entire app is 100% static (no build step, no npm dependencies, embedded SVG pieces, and Web Audio API sound synthesis), it works out of the box on GitHub Pages, Netlify, or any static file server.

---

## Features

- **Play Mode**
  - **vs Bots**: 5 built-in bot personalities powered by iterative-deepening negamax search with alpha-beta pruning, quiescence search, and piece-square tables (`Martin 250`, `Emir 800`, `Nelson 1300`, `Sofia 1650`, `Magnus-Bot 2100`).
  - **Pass & Play**: Local 2-player mode.
  - **Time Controls**: `1 min`, `3 | 2`, `5 min`, `10 min`, and `Unlimited`, with live countdown clocks and increments.
  - **Board Interactions**: Click-to-move, smooth drag-and-drop, promotion picker, takebacks, resign, board flip (`F`), and move-history navigation (`|<`, `<`, `>`, `>|` or `←`/`→` arrow keys).
  - **Annotations**: Right-click squares to highlight (`red` / `green` / `orange`) or right-click-drag to draw arrows.
- **Puzzles Mode**
  - Curated tactical puzzles (Mate in 1/2, Fork, Skewer, Smothered Mate, Morphy Opera Finale, Arabian Mate) with streak tracking, hints, and animated solutions.
- **Analysis Board**
  - Free exploration for both sides with branching from earlier moves, a live evaluation bar, adjustable search depth (`2–4`), and an optional best-move arrow.
- **Testing & Sandbox Lab**
  - Load/copy **FEN** and **PGN** (including preset famous games and edge-case positions like Kiwipete and horizontal en passant pins).
  - Inspect all legal moves in the current position and run **`perft(1–3)`** directly in the browser.
- **Themes & Audio**
  - 4 board themes (`Classic Green`, `Walnut Wood`, `Tournament Blue`, `Midnight Slate`), coordinate toggle, and synthesized Web Audio API sound effects.

---

## Quick Start

Serve the folder with any static HTTP server (required for ES modules). Using the included Python helper:

```bash
python3 server.py 8090
```

Then open **http://127.0.0.1:8090/** in your browser.

---

## Running Engine Tests

The test suite verifies FIDE move generation (`perft` on Startpos, Kiwipete, and Position 3), en passant pins, castling rules, SAN disambiguation, draw rules, PGN round-trip, puzzles, and AI mate detection.

On macOS (using built-in JavaScriptCore):

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/run_tests.js
```

---

## Project Structure

```text
chess-prototype/
├── index.html          # Main app layout & panels
├── styles.css          # Dark-mode theme, board themes & responsive layout
├── server.py           # Lightweight Python local static server
├── js/
│   ├── engine.js       # FIDE chess rules engine, FEN/SAN/PGN, perft
│   ├── ai.js           # Negamax + alpha-beta + quiescence search & bot profiles
│   ├── puzzles.js      # Tactical puzzles & FEN/PGN test presets
│   ├── pieces.js       # Embedded Staunton-style SVG chess pieces
│   ├── sound.js        # Web Audio API procedural sound effects
│   └── app.js          # UI controller, drag-and-drop, clocks, modes
└── tests/
    └── run_tests.js    # Automated engine, AI & puzzle test suite (52 assertions)
```

---

## Ideas for Forks & Contributors (`v0.2+`)

- Move AI search into a **Web Worker** for non-blocking deep analysis
- **Premoves** & `localStorage` persistence for puzzle streak, theme, and audio settings
- **ECO Opening Explorer** labels as moves are played
- **Online Multiplayer** via WebSockets / WebRTC

---

## License

[MIT](LICENSE)
