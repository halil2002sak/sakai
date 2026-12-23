//! Tauri desktop shell for Sakai v2.

use std::sync::Mutex;

use sakai_core::{paths::DataPaths, AppConfig, AppState};
use serde::Serialize;

struct Store {
    paths: DataPaths,
    config: Mutex<AppConfig>,
    state: Mutex<AppState>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: String,
    data_root: String,
}

#[tauri::command]
fn app_info(store: tauri::State<'_, Store>) -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        data_root: store.paths.root.display().to_string(),
    }
}

#[tauri::command]
fn load_config(store: tauri::State<'_, Store>) -> AppConfig {
    store.config.lock().map(|c| c.clone()).unwrap_or_default()
}

#[tauri::command]
fn save_config(store: tauri::State<'_, Store>, config: AppConfig) -> Result<(), String> {
    config
        .save(&store.paths.config_file())
        .map_err(|err| err.to_string())?;
    if let Ok(mut current) = store.config.lock() {
        *current = config;
    }
    Ok(())
}

#[tauri::command]
fn load_state(store: tauri::State<'_, Store>) -> AppState {
    store.state.lock().map(|s| s.clone()).unwrap_or_default()
}

#[tauri::command]
fn save_state(store: tauri::State<'_, Store>, state: AppState) -> Result<(), String> {
    state
        .save(&store.paths.state_file())
        .map_err(|err| err.to_string())?;
    if let Ok(mut current) = store.state.lock() {
        *current = state;
    }
    Ok(())
}

pub fn run() {
    let paths = DataPaths::from_env();
    let _ = paths.ensure();
    let config = AppConfig::load(&paths.config_file()).unwrap_or_default();
    let state = AppState::load(&paths.state_file()).unwrap_or_default();
    let store = Store {
        paths,
        config: Mutex::new(config),
        state: Mutex::new(state),
    };

    tauri::Builder::default()
        .manage(store)
        .invoke_handler(tauri::generate_handler![
            app_info,
            load_config,
            save_config,
            load_state,
            save_state
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Sakai");
}
