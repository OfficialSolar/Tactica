# Tactica

A fast, 100% offline chess trainer with procedural puzzles, interactive lessons, calibrated bot games, and bundled **Stockfish 19** analysis.

## Features

- **Puzzles:** 120 procedural tactical motifs graded across Easy, Medium, Hard, and Adaptive Elo, plus Puzzle Rush, Survival, Saved/Missed decks, and move refutations ("See why").
- **Play:** Local pass-and-play or vs. calibrated bots (Levels 1–25), clocks, premoves, optional live engine aids, and post-game quick analysis.
- **Analyze:** Move tree with variations, PGN import/export, board editor, eval bar, and full game review with move classifications and accuracy graphs.
- **Learn:** Guided tactics, checkmate, endgame, and opening lessons with spaced-repetition daily review and vision/coordinate drills.
- **Offline Desktop & PWA:** Runs fully offline with both Stockfish 19 Lite (1.8 MB) and Full (95 MB) bundled. Built as a lightweight **Tauri v2** Windows app (`.exe` / `.msi`) with signed in-app auto-updates, plus PWA support on web and mobile.

## Download (Windows)

Grab the latest Windows installer (`.exe` NSIS or `.msi`) from [GitHub Releases](https://github.com/OfficialSolar/Tactica/releases). Future updates can be downloaded directly inside **Settings → App Updates**.

## Local Development

```bash
npm install --legacy-peer-deps

npm run dev            # Start Vite dev server (port 3000)
npm run build          # Build production web bundle + Stockfish assets
npm run lint           # TypeScript typecheck (tsc --noEmit)

# Verification scripts
npx tsx scripts/verify-learn.ts
npx tsx scripts/verify-puzzles.ts

# Desktop app (requires Rust toolchain)
npm run tauri:dev
npm run tauri:build
```

## Tech Stack

TypeScript, React 19, Tailwind CSS v4, Vite 8, `chess.js`, **Stockfish 19** (WebAssembly), and **Tauri v2** (Rust).

## Stockfish GPL-3.0 Notice

Tactica bundles unmodified **Stockfish 19** single-threaded WebAssembly builds (`stockfish-19-lite-single` and `stockfish-19-single`) from the [`stockfish`](https://github.com/nmrugg/stockfish.js) npm package (`v19.0.2`, by Nathan Rugg), derived from [Stockfish](https://github.com/official-stockfish/Stockfish).

Stockfish and `stockfish.js` are free software distributed under the **GNU General Public License v3.0 (GPL-3.0)**.
- License text: https://www.gnu.org/licenses/gpl-3.0.html
- `stockfish.js` source: https://github.com/nmrugg/stockfish.js
- Upstream Stockfish source: https://github.com/official-stockfish/Stockfish
