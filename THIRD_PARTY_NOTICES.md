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

## Unverified Asset Audit (`public/assets/aistudio/`)

The media files listed below are currently present in `public/assets/aistudio/` without bundled license files. **Their redistribution rights have not yet been verified** and should be audited or replaced before wide public or commercial redistribution. Open-licensed replacement of these piece sprites, board textures, and audio cues is planned for **v0.1.4**.

| Asset Group | Count | Files / Sample Names | Attribution & License Status | Action Needed |
| --- | --- | --- | --- | --- |
| Chess piece PNG sprites | 12 | `White_King.png_ba1e0c4e.png`, `White_Queen.png_f61f8b19.png`, `White_Rook.png_a65e688c.png`, `White_Bishop.png_4545ec79.png`, `White_Knight.png_ac893e1b.png`, `White_Pawn.png_fa95a806.png`, `Black_King.png_2e615dc7.png`, `Black_Queen.png_a22d929f.png`, `Black_Rook.png_d25adb17.png`, `Black_Bishop.png_36290da7.png`, `Black_Knight.png_97314ab4.png`, `Black_Pawn.png_7b3948cf.png` | Attributed in `src/components/ChessPieces.tsx` to `tirth3575 2D Chess Asset Pack`. **License unverified / no license file bundled.** | Verify upstream license or replace with CC0 / MIT chess sprites before commercial redistribution. |
| Board tileset PNG | 1 | `brown_tileset.png_7c285af8.png` | Attributed alongside the `tirth3575 2D Chess Asset Pack` sprites (`BoardSquare.tsx`). **License unverified / no license file bundled.** | Verify upstream license or replace with CC0 / MIT board textures before commercial redistribution. |
| Audio cues (MP3) | 33 | Sample names: `move-self_935c69a3.mp3`, `move-opponent_2efcd08c.mp3`, `capture_a643e9f6.mp3`, `move-check_0feead08.mp3`, `castle_c98d6290.mp3`, `promote_1e064806.mp3`, `premove_1edc8968.mp3`, `illegal_d344fd3a.mp3`, `puzzle-correct_70a61eae.mp3`, `puzzle-wrong_3fe88bd4.mp3`, `lesson-pass_886ba1bf.mp3`, `lesson-fail_c214f01c.mp3`, `game-start_d2ee0cdf.mp3`, `game-end_46aab75c.mp3`, `tenseconds_59aae875.mp3`, `notification_e915ed58.mp3` | Filenames match standard Chess.com sound cue names. **License & redistribution rights unverified.** | Replace with CC0 / open-licensed (or originally synthesized) audio cues before wide public redistribution. |

<details>
<summary>Full list of 33 MP3 files in <code>public/assets/aistudio/</code></summary>

- `achievement_823458df.mp3`
- `capture_a643e9f6.mp3`
- `castle_c98d6290.mp3`
- `correct_22c6f9f9.mp3`
- `decline_e52c41c2.mp3`
- `drawoffer_86fe44a2.mp3`
- `event-end_bd789fff.mp3`
- `event-start_9c7d2eb4.mp3`
- `event-warning_e046c733.mp3`
- `game-draw_5b315c14.mp3`
- `game-end_46aab75c.mp3`
- `game-lose_902596c1.mp3`
- `game-lose-long_6d6e8bd7.mp3`
- `game-start_d2ee0cdf.mp3`
- `game-win_ff1a429c.mp3`
- `game-win-long_8263fd48.mp3`
- `illegal_d344fd3a.mp3`
- `incorrect_667cea0d.mp3`
- `lesson-fail_c214f01c.mp3`
- `lesson-pass_886ba1bf.mp3`
- `move-check_0feead08.mp3`
- `move-opponent_2efcd08c.mp3`
- `move-self_935c69a3.mp3`
- `notification_e915ed58.mp3`
- `notify_2e512d5d.mp3`
- `premove_1edc8968.mp3`
- `promote_1e064806.mp3`
- `puzzle-correct-2_d00122c0.mp3`
- `puzzle-correct_70a61eae.mp3`
- `puzzle-wrong_3fe88bd4.mp3`
- `scatter_70d52255.mp3`
- `shoutout_bdffdf24.mp3`
- `tenseconds_59aae875.mp3`

</details>
