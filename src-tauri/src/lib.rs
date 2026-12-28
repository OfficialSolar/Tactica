#[cfg(desktop)]
mod engine_cache;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(engine_cache::EngineDownloadState::default())
        .invoke_handler(tauri::generate_handler![
            engine_cache::get_stockfish_full_status,
            engine_cache::download_stockfish_full,
            engine_cache::cancel_stockfish_full_download,
            engine_cache::delete_stockfish_full,
            engine_cache::read_stockfish_full_wasm,
        ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running Tactica");
}
