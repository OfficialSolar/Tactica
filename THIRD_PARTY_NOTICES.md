# Third-Party Notices

Tactica includes or downloads on demand the following third-party software and assets.

## Verified Open-Source Components

### Chess Engine

| Component | Version | License | Source | Notes |
| --- | --- | --- | --- | --- |
| **Stockfish 19** / `stockfish.js` | `19.0.2` | **GPL-3.0** | [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js) · [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) | Unmodified single-threaded WebAssembly builds. `stockfish-19-lite-single` (~1.8 MB) is bundled with the app; `stockfish-19-single` (~95 MB) is downloaded unmodified on demand from the `engine-sf19-full` GitHub Release (sourced from `stockfish` v19.0.2) and cached locally. |

The GNU General Public License v3.0 text is available at: https://www.gnu.org/licenses/gpl-3.0.html

### Frontend & Application Libraries

| Component | Version Range (`package.json`) | License |
| --- | --- | --- |
| `chess.js` | `^1.4.0` | BSD-2-Clause |
| `react` / `react-dom` | `^19.0.1` | MIT |
| `vite` | `^8.3.0` | MIT |
| `@vitejs/plugin-react` | `^6.1.1` | MIT |
| `vite-plugin-pwa` | `^2.0.0` | MIT |
| `tailwindcss` / `@tailwindcss/vite` | `^4.3.3` | MIT |
| `lucide-react` | `^0.546.0` | ISC (permissive, MIT-compatible) |
| **Tauri v2** (`@tauri-apps/api`, `@tauri-apps/cli`, `@tauri-apps/plugin-process`, `@tauri-apps/plugin-updater`) | `^2.13.0`–`^2.14.1` | MIT OR Apache-2.0 |

### Rust Crates (`src-tauri/Cargo.toml`)

| Crate | Version | License |
| --- | --- | --- |
| `tauri`, `tauri-build`, `tauri-plugin-updater`, `tauri-plugin-process` | `2` | MIT OR Apache-2.0 |
| `reqwest` | `0.12` | MIT OR Apache-2.0 |
| `sha2` | `0.10` | MIT OR Apache-2.0 |
| `futures-util` | `0.3` | MIT OR Apache-2.0 |
| `serde`, `serde_json` | `1` | MIT OR Apache-2.0 |

## Unverified Asset Audit (`public/assets/`)

The media files listed below are currently present under `public/assets/` (`pieces/`, `board/`, and `sounds/`) without bundled license files. **Their redistribution rights have not yet been verified** and should be audited or replaced before wide public or commercial redistribution. Open-licensed replacement of these piece sprites, board textures, and audio cues is planned for **v0.1.4**.

| Asset Group | Count | Path & Files | Attribution & License Status | Action Needed |
| --- | --- | --- | --- | --- |
| Chess piece PNG sprites | 12 | `public/assets/pieces/`: `White_King.png`, `White_Queen.png`, `White_Rook.png`, `White_Bishop.png`, `White_Knight.png`, `White_Pawn.png`, `Black_King.png`, `Black_Queen.png`, `Black_Rook.png`, `Black_Bishop.png`, `Black_Knight.png`, `Black_Pawn.png` | Attributed in `src/components/ChessPieces.tsx` to `tirth3575 2D Chess Asset Pack`. **License unverified / no license file bundled.** | Verify upstream license or replace with CC0 / MIT chess sprites before commercial redistribution. |
| Board tileset PNG | 1 | `public/assets/board/brown_tileset.png` | Attributed alongside the `tirth3575 2D Chess Asset Pack` sprites (`BoardSquare.tsx`). **License unverified / no license file bundled.** | Verify upstream license or replace with CC0 / MIT board textures before commercial redistribution. |
| Audio cues (MP3) | 33 | `public/assets/sounds/` (full list below) | Filenames match standard Chess.com sound cue names. **License & redistribution rights unverified.** | Replace with CC0 / open-licensed (or originally synthesized) audio cues before wide public redistribution. |

<details>
<summary>Full list of 33 MP3 files in <code>public/assets/sounds/</code></summary>

- `achievement.mp3`
- `capture.mp3`
- `castle.mp3`
- `correct.mp3`
- `decline.mp3`
- `drawoffer.mp3`
- `event-end.mp3`
- `event-start.mp3`
- `event-warning.mp3`
- `game-draw.mp3`
- `game-end.mp3`
- `game-lose.mp3`
- `game-lose-long.mp3`
- `game-start.mp3`
- `game-win.mp3`
- `game-win-long.mp3`
- `illegal.mp3`
- `incorrect.mp3`
- `lesson-fail.mp3`
- `lesson-pass.mp3`
- `move-check.mp3`
- `move-opponent.mp3`
- `move-self.mp3`
- `notification.mp3`
- `notify.mp3`
- `premove.mp3`
- `promote.mp3`
- `puzzle-correct-2.mp3`
- `puzzle-correct.mp3`
- `puzzle-wrong.mp3`
- `scatter.mp3`
- `shoutout.mp3`
- `tenseconds.mp3`

</details>
