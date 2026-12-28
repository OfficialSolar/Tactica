use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

pub const STOCKFISH_FULL_URL: &str =
    "https://github.com/OfficialSolar/Tactica/releases/download/engine-sf19-full/stockfish-19-single.wasm";
pub const STOCKFISH_FULL_SHA256: &str =
    "991bede2f253ebb08ff01fcc48270f4b9c8e66b12d5bd5f8d6f52eb3e3b3a740";
pub const STOCKFISH_FULL_VERSION: &str = "19.0.2";
pub const STOCKFISH_FULL_EXPECTED_BYTES: u64 = 99_169_054;
const STOCKFISH_FULL_FILENAME: &str = "stockfish-19-single.wasm";
const STOCKFISH_PART_FILENAME: &str = "stockfish-19-single.wasm.part";
const PROGRESS_EVENT: &str = "stockfish-download-progress";

#[derive(Default)]
pub struct EngineDownloadState {
    pub cancel_flag: Arc<AtomicBool>,
    pub active: Arc<AtomicBool>,
}

struct ActiveGuard(Arc<AtomicBool>);

impl Drop for ActiveGuard {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineCacheStatus {
    pub installed: bool,
    pub bytes: u64,
    pub version: String,
    pub expected_bytes: u64,
    pub downloading: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadProgressPayload {
    loaded: u64,
    total: u64,
}

fn engine_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(base.join("engines"))
}

fn engine_paths(app: &tauri::AppHandle) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let dir = engine_dir(app)?;
    let final_path = dir.join(STOCKFISH_FULL_FILENAME);
    let part_path = dir.join(STOCKFISH_PART_FILENAME);
    Ok((dir, final_path, part_path))
}

fn to_hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

fn build_status(app: &tauri::AppHandle, downloading: bool) -> Result<EngineCacheStatus, String> {
    let (_, final_path, _) = engine_paths(app)?;
    let (installed, bytes) = match fs::metadata(&final_path) {
        Ok(meta) if meta.is_file() && meta.len() > 0 => (true, meta.len()),
        _ => (false, 0),
    };
    Ok(EngineCacheStatus {
        installed,
        bytes,
        version: STOCKFISH_FULL_VERSION.to_string(),
        expected_bytes: STOCKFISH_FULL_EXPECTED_BYTES,
        downloading,
    })
}

#[tauri::command]
pub fn get_stockfish_full_status(
    app: tauri::AppHandle,
    state: tauri::State<'_, EngineDownloadState>,
) -> Result<EngineCacheStatus, String> {
    build_status(&app, state.active.load(Ordering::SeqCst))
}

#[tauri::command]
pub fn cancel_stockfish_full_download(
    state: tauri::State<'_, EngineDownloadState>,
) -> Result<(), String> {
    state.cancel_flag.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn delete_stockfish_full(app: tauri::AppHandle) -> Result<(), String> {
    let (_, final_path, part_path) = engine_paths(&app)?;
    if final_path.exists() {
        fs::remove_file(&final_path)
            .map_err(|e| format!("Failed to remove cached engine file: {e}"))?;
    }
    if part_path.exists() {
        let _ = fs::remove_file(&part_path);
    }
    Ok(())
}

#[tauri::command]
pub async fn download_stockfish_full(
    app: tauri::AppHandle,
    state: tauri::State<'_, EngineDownloadState>,
) -> Result<EngineCacheStatus, String> {
    state
        .active
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .map_err(|_| "A Stockfish 19 Full download is already in progress.".to_string())?;
    let _guard = ActiveGuard(Arc::clone(&state.active));
    state.cancel_flag.store(false, Ordering::SeqCst);
    let cancel_flag = Arc::clone(&state.cancel_flag);

    let (dir, final_path, part_path) = engine_paths(&app)?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create engine cache directory: {e}"))?;
    if part_path.exists() {
        let _ = fs::remove_file(&part_path);
    }

    let response = reqwest::get(STOCKFISH_FULL_URL)
        .await
        .map_err(|e| format!("Failed to connect to download server: {e}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "Download failed with HTTP status {}.",
            response.status()
        ));
    }

    let total = response
        .content_length()
        .filter(|&len| len > 0)
        .unwrap_or(STOCKFISH_FULL_EXPECTED_BYTES);

    let mut file = File::create(&part_path)
        .map_err(|e| format!("Failed to create temporary engine file: {e}"))?;
    let mut hasher = Sha256::new();
    let mut loaded: u64 = 0;
    let mut last_emit = Instant::now();
    let mut stream = response.bytes_stream();

    let _ = app.emit(PROGRESS_EVENT, DownloadProgressPayload { loaded: 0, total });

    while let Some(chunk_res) = stream.next().await {
        if cancel_flag.load(Ordering::SeqCst) {
            drop(file);
            let _ = fs::remove_file(&part_path);
            return Err("Download cancelled.".to_string());
        }

        let chunk = match chunk_res {
            Ok(c) => c,
            Err(e) => {
                drop(file);
                let _ = fs::remove_file(&part_path);
                return Err(format!("Download stream interrupted: {e}"));
            }
        };

        if let Err(e) = file.write_all(&chunk) {
            drop(file);
            let _ = fs::remove_file(&part_path);
            return Err(format!("Failed to write engine file to disk: {e}"));
        }

        hasher.update(&chunk);
        loaded += chunk.len() as u64;

        if last_emit.elapsed() >= Duration::from_millis(60) || loaded >= total {
            last_emit = Instant::now();
            let _ = app.emit(PROGRESS_EVENT, DownloadProgressPayload { loaded, total });
        }
    }

    if let Err(e) = file.flush() {
        drop(file);
        let _ = fs::remove_file(&part_path);
        return Err(format!("Failed to flush engine file: {e}"));
    }
    drop(file);

    if cancel_flag.load(Ordering::SeqCst) {
        let _ = fs::remove_file(&part_path);
        return Err("Download cancelled.".to_string());
    }

    let digest = to_hex_lower(&hasher.finalize());
    if digest != STOCKFISH_FULL_SHA256 {
        let _ = fs::remove_file(&part_path);
        return Err(format!(
            "Downloaded engine failed SHA-256 verification (got {digest})."
        ));
    }

    if final_path.exists() {
        let _ = fs::remove_file(&final_path);
    }
    fs::rename(&part_path, &final_path).map_err(|e| {
        let _ = fs::remove_file(&part_path);
        format!("Failed to finalize cached engine file: {e}")
    })?;

    let _ = app.emit(
        PROGRESS_EVENT,
        DownloadProgressPayload {
            loaded,
            total: loaded.max(total),
        },
    );

    build_status(&app, false)
}

#[tauri::command]
pub async fn read_stockfish_full_wasm(app: tauri::AppHandle) -> Result<tauri::ipc::Response, String> {
    let (_, final_path, _) = engine_paths(&app)?;
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        fs::read(&final_path).map_err(|e| format!("Cached Stockfish Full file unavailable: {e}"))
    })
    .await
    .map_err(|e| format!("Background read task failed: {e}"))??;
    Ok(tauri::ipc::Response::new(bytes))
}
