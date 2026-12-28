# Tactica

A fast, 100% offline chess trainer with procedural puzzles, interactive lessons, calibrated bot games, and bundled **Stockfish 19** analysis.

## Features

- **Puzzles:** 120 procedural tactical motifs graded across Easy, Medium, Hard, and Adaptive Elo, plus Puzzle Rush, Survival, Saved/Missed decks, and move refutations ("See why").
- **Play:** Local pass-and-play or vs. calibrated bots (Levels 1–25), clocks, premoves, optional live engine aids, and post-game quick analysis.
- **Analyze:** Move tree with variations, PGN import/export, board editor, eval bar, and full game review with move classifications and accuracy graphs.
- **Learn:** Guided tactics, checkmate, endgame, and opening lessons with spaced-repetition daily review and vision/coordinate drills.
- **Offline Desktop & PWA:** Runs offline with **Stockfish 19 Lite** (1.8 MB) bundled; **Stockfish 19 Full** (~95 MB) downloads once on demand and caches locally across updates (manageable under **Settings → Manage Engine Cache**). Built with **Tauri v2** for Windows (`.exe` / `.msi`, with signed in-app auto-updates) and macOS Apple Silicon (`.dmg`), plus PWA support on web and mobile.

## Download

Grab the latest installers from [GitHub Releases](https://github.com/OfficialSolar/Tactica/releases). See [CHANGELOG.md](CHANGELOG.md) for release notes.

- **Windows:** Download the `.exe` (NSIS) or `.msi` installer. Future updates install directly inside **Settings → App Updates**.
- **macOS (Apple Silicon):** Download the unsigned `.dmg` and drag `Tactica.app` into **Applications**. On first launch, bypass Gatekeeper by **Right-click → Open**, or run:
  ```bash
  xattr -dr com.apple.quarantine /Applications/Tactica.app
  ```

## Local Development

```bash
npm install --legacy-peer-deps

npm run dev            # Start Vite dev server (port 3000)
npm run build          # Build production web bundle + Stockfish Lite assets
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

## Stockfish GPL-3.0 & Third-Party Notices

Tactica bundles unmodified **Stockfish 19 Lite** (`stockfish-19-lite-single`, ~1.8 MB) and downloads unmodified **Stockfish 19 Full** (`stockfish-19-single`, ~95 MB) on demand from the `engine-sf19-full` GitHub Release. Both single-threaded WebAssembly builds come from the [`stockfish`](https://github.com/nmrugg/stockfish.js) npm package (`v19.0.2`, by Nathan Rugg), derived from [Stockfish](https://github.com/official-stockfish/Stockfish).

Stockfish and `stockfish.js` are free software distributed under the **GNU General Public License v3.0 (GPL-3.0)**.
- License text: https://www.gnu.org/licenses/gpl-3.0.html
- `stockfish.js` source: https://github.com/nmrugg/stockfish.js
- Upstream Stockfish source: https://github.com/official-stockfish/Stockfish

For all open-source licenses and the `public/assets/aistudio/` asset audit, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
