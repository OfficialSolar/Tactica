# Third-Party Notices

Tactica includes or downloads on demand the following third-party software. All chess piece graphics, board textures, brand icons, and procedural Web Audio sound cues are original Tactica assets.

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

## Tactica Media Assets

As of **v0.1.4**, board textures and brand icons use original Tactica assets licensed under **GPL-3.0-or-later** (see [LICENSE](LICENSE)):

- **Chess pieces — Default (`public/assets/pieces/*.svg`):** 12 multi-layer vector SVG sprites traced from Tactica's pre-existing PNG piece sprites to preserve identical silhouettes, outlines, and shading.
- **Board tilesets (`public/assets/board/brown_tileset.svg`, `public/assets/board/blue_tileset.svg`):** Original solid-color 200×100 SVG two-tile board assets.
- **Sound effects (`public/assets/sounds/*.mp3`, `src/utils/sound.ts`):** Restored original bundled MP3 audio assets (33 files).
- **Brand logo & derived icons (`public/icon.svg`, `src-tauri/icons/`, `src-tauri/nsis/*.bmp`):** Original Tactica split-rook emblem rasterized via `scripts/generate-brand-icons.py`.

### Additional Chess Piece Sets (`public/assets/pieces/<set>/`)

Sourced from [sharechess.github.io](https://sharechess.github.io):

| Set | Author | License |
| --- | --- | --- |
| `libra` | sadsnake1 | CC BY-NC-SA 4.0 |
| `pixel` | therealqtpi | AGPL-3.0+ |
| `caliente` | Leonid Gordenin ("avi") | CC BY-NC-SA 4.0 |
| `maestro` | sadsnake1 | CC BY-NC-SA 4.0 |
| `merida` | Armando Hernandez Marroquin | GPL-2.0+ |
| `staunty` | sadsnake1 | CC BY-NC-SA 4.0 |
| `tatiana` | sadsnake1 | CC BY-NC-SA 4.0 |
