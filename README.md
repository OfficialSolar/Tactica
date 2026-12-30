# Tactica

A fast, 100% offline chess trainer with procedural puzzles, interactive lessons, calibrated bot games, and bundled **Stockfish 19** analysis.

[![Latest Release](https://img.shields.io/github/v/release/OfficialSolar/Tactica)](https://github.com/OfficialSolar/Tactica/releases/latest)
[![Build Desktop App](https://github.com/OfficialSolar/Tactica/actions/workflows/build-desktop.yml/badge.svg)](https://github.com/OfficialSolar/Tactica/actions/workflows/build-desktop.yml)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Web-2F6F4E)](https://github.com/OfficialSolar/Tactica/releases)

![Tactica desktop](docs/screenshots/desktop.png?v=0.1.7)

<!-- Mobile screenshot will be added after mobile header polish:
![Tactica mobile](docs/screenshots/mobile.png)
-->

## Features

- **Puzzles:** 147 procedural tactical motifs (Easy, Medium, Hard, and Adaptive Elo) including animated human blunder setups, advanced multi-move patterns, category filters (`Blunders`, `Advanced`, `Forks`, `Pins`, `Mates`, `Endgames`, `Saves`), daily goal & streak tracking, post-solve coaching blurbs, Puzzle Rush, Survival, `All` / `Saved` / `Missed` decks, and move refutations ("See why").
- **Play:** Local pass-and-play or vs. calibrated bots (Levels 1–25), custom starting positions (`Standard`, `Custom FEN`, or `Opening` presets), clocks, premoves, optional live engine aids, and post-game quick analysis.
- **Analyze:** Move tree with variations, offline ECO **Opening Explorer**, `Import` (`PGN`/`FEN`) & export, board editor, eval bar, **Play vs. Bot from here**, and full game review with move classifications and accuracy graphs.
- **Learn:** 25 guided tactics, checkmate, and endgame lessons plus 26 interactive opening lessons (backed by a 282-line ECO opening book), spaced-repetition daily review, and vision/coordinate drills.
- **Offline Desktop & PWA:** Runs offline with **Stockfish 19 Lite** (1.8 MB) bundled; **Stockfish 19 Full** (~95 MB) downloads once on demand and caches locally across updates (manageable under **Settings → Manage Engine Cache**). Built with **Tauri v2** for Windows (`.exe` / `.msi`, with branded dark slate NSIS installer/updater and signed in-app auto-updates) and macOS Apple Silicon (`.dmg`), plus PWA support on web and mobile.

## Download

Grab the latest installers from [GitHub Releases](https://github.com/OfficialSolar/Tactica/releases). See [CHANGELOG.md](CHANGELOG.md) for release notes.

- **Windows:** Download the `.exe` (NSIS) or `.msi` installer. Future updates install directly inside **Settings → App Updates**.
- **macOS (Apple Silicon):** Download the unsigned `.dmg` and drag `Tactica.app` into **Applications**. On first launch, bypass Gatekeeper by **Right-click → Open**, or run:
  ```bash
  xattr -dr com.apple.quarantine /Applications/Tactica.app
  ```
- **Web & Mobile (PWA):** Serve the built `dist/` folder from any static host (or run locally with `npm run preview`). In **Safari (iOS/iPadOS)** tap **Share → Add to Home Screen**; in **Edge/Chrome** choose **Install app** from the address bar or browser menu.

## Controls & Shortcuts

| Context | Shortcut | Action |
| --- | --- | --- |
| Practice | `H` | Show next hint |
| Practice | `R` | Retry puzzle |
| Practice | `N` | Next puzzle |
| Practice | `Space` | Exit refutation / retry wrong move / next puzzle after solve |
| Practice / Rush / Survival | `←` / `→` | Step backward / forward through moves and refutations |
| Rush / Survival | `Space` | Start run / play again |
| Analyze | `←` / `→` | Previous / next move |
| Analyze | `Home` / `End` | Jump to start / end of line |
| Analyze | `F` | Flip board |
| Learn | `←` / `→` | Previous / next unlocked step |
| Learn | `Space` / `Enter` | Continue or advance step |
| Learn | `P` / `H` / `R` | Play demo / hint (drill) / reset demo or restart spar |
| Learn (Spar) | `U` / `Z` / `Backspace` | Take back last move |
| Board (all modes) | Right-click drag / click | Draw red arrow / highlight square (hold `Shift` for amber) |
| Drawers & modals | `Escape` | Close drawer, modal, or lesson view |

## Local Development

```bash
# Install dependencies (see peer-dep note below)
npm install --legacy-peer-deps

# Start Vite dev server (port 3000)
npm run dev

# Build production web bundle + Stockfish Lite assets
npm run build

# TypeScript typecheck (tsc --noEmit)
npm run lint

# Run curriculum & puzzle verification scripts
npx tsx scripts/verify-learn.ts
npx tsx scripts/verify-puzzles.ts

# Desktop app (requires Rust toolchain)
npm run tauri:dev
npm run tauri:build
```

> **Note on `--legacy-peer-deps`:** Earlier versions pinned `esbuild@^0.25.0`, which conflicted with Vite 8's optional peer range (`esbuild@"^0.27.0 || ^0.28.0"`). `esbuild` has been removed from `package.json`, though CI still uses `--legacy-peer-deps` until `bun.lock` is refreshed.
>
> **Desktop prerequisites:** Running `tauri:dev` or `tauri:build` requires Rust and platform build tools — see the official [Tauri v2 Prerequisites](https://v2.tauri.app/start/prerequisites/).

## Tech Stack

TypeScript, React 19, Tailwind CSS v4, Vite 8, `chess.js`, **Stockfish 19** (WebAssembly), and **Tauri v2** (Rust).

## Stockfish GPL-3.0 & Third-Party Notices

Tactica bundles unmodified **Stockfish 19 Lite** (`stockfish-19-lite-single`, ~1.8 MB) and downloads unmodified **Stockfish 19 Full** (`stockfish-19-single`, ~95 MB) on demand from the `engine-sf19-full` GitHub Release. Both single-threaded WebAssembly builds come from the [`stockfish`](https://github.com/nmrugg/stockfish.js) npm package (`v19.0.2`, by Nathan Rugg), derived from [Stockfish](https://github.com/official-stockfish/Stockfish).

Stockfish and `stockfish.js` are free software distributed under the **GNU General Public License v3.0 (GPL-3.0)**.
- License text: https://www.gnu.org/licenses/gpl-3.0.html
- `stockfish.js` source: https://github.com/nmrugg/stockfish.js
- Upstream Stockfish source: https://github.com/official-stockfish/Stockfish

For all open-source licenses and the `public/assets/` asset audit, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
