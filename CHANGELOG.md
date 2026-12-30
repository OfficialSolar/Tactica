# Changelog

All notable changes to Tactica are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.7] - 2026-12-30

### Added
- **Offline Opening Explorer (Analyze):** Collapsible book tree card with ECO codes, click-to-play SAN continuations, 4 unclipped rows, and clean bottom frequency bars.
- **Expanded opening book & lessons:** Grew the offline opening book to **282 ECO-tagged lines (2,488 moves)** with **46 starting-position presets**, and added **12 new interactive opening lessons** (**26 total**, 13 White / 13 Black, 255 moves).
- **Custom starting positions in Play vs. Bot:** Start from **Standard**, a validated **Custom FEN**, or any **Opening** preset, with custom-FEN-aware repetition checks, takebacks, Quick Review, and `[SetUp "1"]` / `[FEN]` PGN headers.
- **`Play vs. Bot from here` handoff:** Launch a bot game straight from the current Analysis position (or via the Share menu in Puzzles and Analysis).
- **Victory & checkmate animations:** Refined spring piece-glide and capture-ghost easing, plus an optional checkmate/victory celebration glow with a **Victory Animations** toggle in Settings (persisted and backed up).
- **Active-tab reset:** Preserves `Play`, `Analyze`, and `Learn` state across tab switches; clicking the already-active tab resets it to its first view (`Puzzle` → Practice, `Learn` → Hub, `Analyze` → starting position). `Play` is intentionally skipped so misclicks never erase a game.
- **Stockfish crash recovery & `Restart Engine`:** Added silent single auto-restart on runtime crashes, FEN validation, `postMessage` guards, readable worker error messages, and a manual **Restart Engine** button on error in Analyze.

### Changed
- **Warm Web Audio cues:** Replaced `correct`, `lessonPass`, `gameEnd`, `gameLose`, and `gameDraw` MP3s with smooth ADSR-synthesized Web Audio cues routed through category gains (no early cut-off, quieter lesson complete, non-scratchy loss/draw/resign sounds).
- **Settings updater notice:** Removed clipped release notes in Settings and replaced them with a `"Visit OfficialSolar/Tactica for patch notes"` link to GitHub Releases.
- **4px/8px spacing refactor:** Standardized spacing tokens, converted `space-y-*` stacks to parent-owned `flex flex-col gap-*`, and removed negative margins across core desktop components (mobile overhaul deferred to `v1.0`).
- **Refreshed dark-mode previews:** Updated `docs/screenshots/desktop.png` and `docs/screenshots/social-preview.png`.

### Fixed
- **Premoves in Bot games:** Fixed `precomputedGrid !== undefined` → `!= null` in `src/utils/premoves.ts` so the first click/drag premove works when the queue is empty.
- **Learn premature arrows & highlights:** Fixed `OpeningTrainer` rendering the upcoming move's arrow/red square early, and corrected a pre-existing invalid arrow in `op-sicilian-black` move #10 (`g6`).

## [0.1.6] - 2026-12-29

### Added
- **7 new SVG chess piece sets:** Added **Libra**, **Pixel**, **Caliente**, **Maestro**, **Merida**, **Staunty**, and **Tatiana** alongside **Default**, with a 4-column **Piece Set** preview grid in Settings, persistence in local storage and JSON backups, and attributions in `THIRD_PARTY_NOTICES.md`.
- **Draggable, animated segmented controls (`SlidingSegmentedControl`):** Every segmented bar in the app now features a smooth sliding thumb that follows your cursor/finger when held and dragged — including Difficulty, Deck (`All / Saved / Missed`), Play As, Time Control, **`Analyze / Edit Board / Import`**, **`Lite / Full`**, Board Editor **`White / Black`**, Rush **`3 Minutes / 5 Minutes`**, Stats **`Stats / History`**, Settings **`Light / Dark`**, **Board Size**, and **Daily Puzzle Goal**.
- **Analysis `Import` panel (`PGN` / `FEN`):** Renamed the `PGN` sub-tab to **`Import`**, added a **`PGN / FEN`** format toggle, renamed **`.pgn`** to **`Export`** (supports `.pgn` and `.fen`), locked the textarea (`resize-none`), and added automatic PGN/FEN detection on load.
- **Minimal Discord-style Windows NSIS installer:** Clean header/sidebar art with no ellipses, a minimal emerald **`Install`** button and close `×` on fresh installs only, and zero-click auto-relaunch on upgrades/updates.
- **One-time daily goal streak toast:** Displays `"{x} Day Streak!"` once per calendar day when reaching your daily goal and fades away automatically (replacing the permanent streak pill).

### Changed
- **Removed `Review` queue & deck bubbles:** Simplified puzzle decks to clean text-only **`All` / `Saved` / `Missed`** tabs with no badges or dots. Saving a puzzle only bookmarks it under **Saved**.
- **Direct `Analyze` share action:** Renamed `"Copy Analysis Link"` to **`"Analyze"`** in the Share menu across Puzzles, Play, and Analysis so it opens the current position straight inside the **Analyze** tab.
- **Removed puzzle drag hint text** (`"Drag or click a piece · Right-drag for arrows"`) for a cleaner panel.
- **Instant Light ↔ Dark theme switch** with 2-frame transition suppression so colors snap cleanly without lag.
- **Toggle switch squash-and-stretch animation** on click.
- **Sleeker board arrows** that appear only after placing (no live right-drag preview arrow).
- **Shorter, quieter Learn sounds** (`lessonPass` / `lessonFail`).

### Fixed
- **Zero outer scrollbar scaling:** Viewport-aware `ResizeObserver` layout and `lg:h-dvh lg:overflow-hidden` ensure desktop never shows an outer scrollbar, with uniform slim arrowless scrollbars inside drawers and panels.
- **Analysis bottom action bar wrap:** Kept `Undo`, `Flip`, `Reset`, `FEN`, and **Share** neatly aligned on a single row.

## [0.1.5] - 2026-12-29

### Fixed
- **Piece drag cursor offset:** Removed lingering `transform` fill modes (`both` → `backwards`) from `animate-mode-fade` and `animate-board-shake` and portaled the floating dragged piece to `document.body` so dragged pieces stay dead-center under the cursor in every mode.
- **Desktop vertical scrolling:** Tightened `<main>` padding and matched `computeBoardMax` to exact header + padding height so desktop viewports (`1280×800`, `1920×1080`, `2560×1440`) fit cleanly with zero scrollbar and more space for the board.

### Changed
- **Restored original MP3 sound assets:** Reverted all 33 bundled `.mp3` cues and `src/utils/sound.ts` while keeping all other `v0.1.4` upgrades (traced SVG pieces, solid brown/blue SVG boards, new `icon.svg`, custom titlebar, scaling, preloading, daily goal toggle, and puzzle realism fix).
- **Full-word deck filter pills:** Redesigned the deck selector to full-width **`All` / `Review` / `Saved` / `Missed`** tabs (no abbreviations) with a matching sliding indicator and a full-width **`Puzzle type`** dropdown underneath on both desktop and mobile.

## [0.1.4] - 2026-12-29

### Added
- **Unified Windows custom titlebar (Tauri v2):** Frameless window with drag region and theme-matched minimize/maximize/close controls integrated straight into `AppHeader`.
- **New glowing emerald split-rook logo (`icon.svg`):** Displayed in `AppHeader` and regenerated across all favicons, PWA icons, Tauri `.ico`/`.icns`/`.png`/Android/iOS icons, and NSIS installer/updater bitmaps (`scripts/generate-brand-icons.py`).
- **Vector SVG chess pieces & solid board tilesets:** Replaced all 12 PNG piece sprites with multi-layer vector-traced SVGs matching the original outlines and shading, replaced the brown wood-grain PNG with a clean solid flat `brown_tileset.svg`, and added a matching `blue_tileset.svg` so boards and pieces stay razor-sharp at any monitor size.
- **Procedural Web Audio sound engine:** Replaced all 33 external MP3 files with original synthesized Staunton wood clicks, captures, check pings, and harmonic solve chords (clearing all unverified media assets in `THIRD_PARTY_NOTICES.md`).
- **Intelligent viewport-aware board scaling:** Replaced the `75%–125%` (`820px` cap) slider with **Auto / Compact / Balanced / Max** presets that fill large monitors (27" 1440p/4K) while keeping sidebars comfortable.
- **Compact puzzle type dropdown (`Type: All ▾`):** Collapsed the stacked filter rows into a sleek 2-row header with sliding difficulty indicator pill.
- **Show Daily Goal & Streak toggle:** Added under **Settings → Practice Goals** to hide daily progress bars/badges without resetting saved stats.
- **Category-aware puzzle preloading:** Added per-`(difficulty, category)` preload queues (`PRELOAD_CATEGORY`) and anti-flash loading delays for near-instant **Next Puzzle** transitions.
- **Cohesive animations:** Added dropdown pop-in, mode cross-fades, check pulse rings, legal-target pops, drag lift shadow, emerald solve glow, Elo delta pop, and smooth progress bar fill (respecting `prefers-reduced-motion`).

### Fixed
- Prevented unrealistic/impossible puzzle positions (duplicate same-color bishops, extra promoted pieces, tripled pawns, multiple doubled pawn files per side, and impossible pawn stacks) via strict `hasRealisticPieceDistribution` validation and `addSurroundingNoise` guards, and updated 5 hardcoded motif templates.
- Fixed mobile (`390px`) header overflow clipping the Settings button and `"White to move"` turn label truncation.

## [0.1.3] - 2026-12-29

### Added
- **Expanded offline puzzle engine (147 active motifs):**
  - **13 Common Human Blunder templates** (`blunderMotifs.ts`) with animated opponent blunder setup moves (`preSetupFen` + `setupUci`): greedy captures, premature queen raids, weakened king diagonals, wrong recaptures, opening traps, pins/skewers, knight fork blindspots, back-rank/luft oversights, and endgame blunders.
  - **14 Harder-to-See Tactical Patterns** (`advancedMotifs.ts`): Zwischenzug, Desperado, Quiet forcing threats, X-ray attacks/defense, Overloaded defenders, Cross-pins, Interference, Decoy forks/skewers, Clearance, Discovered attack chains, Pawn breakthroughs, Underpromotions (stalemate avoidance & knight fork), and Defensive counter-resources.
  - **Plausible human blunder mining:** Upgraded self-play mining across Easy, Medium, and Hard with opening-book seeds and tempting-blunder selection (no trivial 1-move hangs on Medium/Hard).
- **Practice category filter:** Filter puzzles by `All`, `Blunders`, `Advanced`, `Forks`, `Pins`, `Mates`, `Endgames`, or `Saves` on both desktop and mobile.
- **Daily Puzzle Goal & Streak tracker:** Default 10 puzzles/day (configurable to `5 / 10 / 15 / 20 / 30` in Settings), persisted locally and in JSON backups, with progress bar and daily goal streak badge.
- **Post-solve coaching blurbs:** Concise 1-sentence tactical takeaways shown **after** solving or revealing the solution (including setup blunder SAN context like `After ...Qxe4??, ...`). Hints remain minimal.
- **6 new interactive Opening lessons** (8 → 14 total): Scotch Game, Vienna Game, English Opening, Scandinavian Defense, Slav Defense, and Nimzo-Indian Defense.
- **Branded Windows installer, updater & uninstaller:** Dark slate & emerald NSIS MUI2 theme with custom sidebar/header art, automatic skip of setup pages on upgrades/re-runs with auto-relaunch, and matching uninstaller.

### Changed
- Scaled puzzle motif and family cooldown windows to match the expanded 147-motif catalog.
- Preserved specific motif labels (`Opening Trap`, `Greedy Capture`, `Weak Diagonal`, `Zwischenzug`, `Desperado`, `X-Ray Attack`, `Overloaded Defender`, `Cross-Pin`, `Interference`, `Pawn Breakthrough`, `Defensive Resource`, `Quiet Threat`, `Trapped Piece`).
- Noted planned open-licensed replacement of `public/assets/aistudio/` assets for `v0.1.4` in `THIRD_PARTY_NOTICES.md`.

## [0.1.2] - 2026-12-28

### Added
- **On-demand Stockfish 19 Full engine download:** Stockfish 19 Full (~95 MB) now downloads once on demand from the `engine-sf19-full` GitHub Release and caches locally across updates, reducing installer sizes by ~95 MB. Added **Manage Engine Cache** in Settings.
- **Missed-puzzle / Spaced-Repetition Review queue:** Added SM-2 scheduling and a dedicated **Review** tab for revisiting missed puzzles.
- **Export / Share menu:** Copy FEN/PGN, Download `.pgn`, Copy Analysis Link, and export a Clean Board PNG snapshot.
- **Board Size scaling slider:** Resize the board between 75% and 125% in Settings.
- **Learn lesson keyboard shortcuts:** Added intuitive keyboard shortcuts for stepping through interactive lessons.
- **Apple Silicon macOS builds & automated release notes:** Added unsigned `aarch64-apple-darwin` DMG builds in CI and automated GitHub Releases / `latest.json` release notes extracted from `CHANGELOG.md`.
- **Third-party notices:** Added `THIRD_PARTY_NOTICES.md` with open-source license attributions and an audit of `public/assets/aistudio/`.

### Changed
- Lowered the default and playback volume for **Events & Alerts** audio cues.
- Changed the default right-click annotation highlight and arrow color to **red** (hold `Shift` for amber).
- Hidden the **Haptic Feedback** setting on unsupported devices.
- Authored 21 distinct **Learn** concept FENs to eliminate Drill #1 spoilers.

### Fixed
- Resolved 6 canonical-FEN puzzle motif overlaps.
- Fixed Vite `__dirname` warnings during build.

### Notes
- **macOS first launch (unsigned Apple Silicon DMG):** Because the macOS build is unsigned, Gatekeeper may block it on first launch. Either **Right-click → Open** `Tactica.app` in Applications, or run:
  ```bash
  xattr -dr com.apple.quarantine /Applications/Tactica.app
  ```

## [0.1.1] - 2026-12-28

### Fixed
- Resolved an Analyze engine race condition.
- Cleared stale WebView2 service worker caches in the Tauri desktop app.

### Changed
- UI and sound polish: removed the puzzle keybind guide, rounded the top and bottom edges of the EvalBar, trimmed and lowered the Puzzle Complete sound, and modernized the Settings scrollbar.

## [0.1.0] - 2026-12-28

### Added
- Initial Tauri v2 Windows desktop release (`.exe` NSIS & `.msi`) with signed in-app auto-updater.
- Offline procedural puzzles, **Play** (local & calibrated bots), **Analyze**, **Learn**, and bundled **Stockfish 19**.
