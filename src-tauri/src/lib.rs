//! Tauri desktop shell for Sakai v2.

mod terminal;

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use sakai_core::{files, paths::DataPaths, AppConfig, AppState};
use serde::Serialize;
use terminal::{ShellInfo, TerminalManager};

struct Store {
    paths: DataPaths,
    config: Mutex<AppConfig>,
    state: Mutex<AppState>,
}

struct FileRoot(Mutex<PathBuf>);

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
    config.save(&store.paths.config_file()).map_err(|err| err.to_string())?;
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
    state.save(&store.paths.state_file()).map_err(|err| err.to_string())?;
    if let Ok(mut current) = store.state.lock() {
        *current = state;
    }
    Ok(())
}

// ----- files -----

fn current_root(file_root: &tauri::State<'_, FileRoot>) -> Result<PathBuf, String> {
    file_root
        .0
        .lock()
        .map(|path| path.clone())
        .map_err(|_| "file root lock poisoned".to_string())
}

#[tauri::command]
fn files_root(file_root: tauri::State<'_, FileRoot>) -> Result<String, String> {
    Ok(current_root(&file_root)?.display().to_string())
}

#[tauri::command]
fn files_set_root(path: String, file_root: tauri::State<'_, FileRoot>) -> Result<String, String> {
    let candidate = PathBuf::from(path.trim());
    let meta = std::fs::metadata(&candidate).map_err(|err| err.to_string())?;
    if !meta.is_dir() {
        return Err("not a folder".into());
    }
    let canonical = std::fs::canonicalize(&candidate).map_err(|err| err.to_string())?;
    let display = canonical.display().to_string();
    if let Ok(mut root) = file_root.0.lock() {
        *root = canonical;
    }
    Ok(display)
}

#[tauri::command]
async fn files_list(
    relative: String,
    file_root: tauri::State<'_, FileRoot>,
) -> Result<Vec<files::FileEntry>, String> {
    let root = current_root(&file_root)?;
    files::list(&root, &relative).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_read(relative: String, file_root: tauri::State<'_, FileRoot>) -> Result<String, String> {
    let root = current_root(&file_root)?;
    files::read_text(&root, &relative).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_write(
    relative: String,
    content: String,
    file_root: tauri::State<'_, FileRoot>,
) -> Result<(), String> {
    let root = current_root(&file_root)?;
    files::write_text(&root, &relative, &content).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_create_file(relative: String, file_root: tauri::State<'_, FileRoot>) -> Result<(), String> {
    let root = current_root(&file_root)?;
    files::create_file(&root, &relative).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_create_dir(relative: String, file_root: tauri::State<'_, FileRoot>) -> Result<(), String> {
    let root = current_root(&file_root)?;
    files::create_dir(&root, &relative).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_rename(
    relative: String,
    new_name: String,
    file_root: tauri::State<'_, FileRoot>,
) -> Result<String, String> {
    let root = current_root(&file_root)?;
    files::rename(&root, &relative, &new_name).await.map_err(|err| err.to_string())
}

#[tauri::command]
async fn files_delete(relative: String, file_root: tauri::State<'_, FileRoot>) -> Result<(), String> {
    let root = current_root(&file_root)?;
    files::delete(&root, &relative).await.map_err(|err| err.to_string())
}

// ----- terminal -----

#[tauri::command]
fn term_shells() -> Vec<ShellInfo> {
    terminal::shells()
}

#[tauri::command]
fn term_create(
    app: tauri::AppHandle,
    manager: tauri::State<'_, TerminalManager>,
    id: String,
    shell: String,
    cols: u16,
    rows: u16,
    cwd: Option<String>,
) -> Result<(), String> {
    manager.create(&app, &id, &shell, cols, rows, cwd.as_deref().map(Path::new))
}

#[tauri::command]
fn term_write(manager: tauri::State<'_, TerminalManager>, id: String, data: String) -> Result<(), String> {
    manager.write(&id, &data)
}

#[tauri::command]
fn term_resize(manager: tauri::State<'_, TerminalManager>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    manager.resize(&id, cols, rows)
}

#[tauri::command]
fn term_close(manager: tauri::State<'_, TerminalManager>, id: String) {
    manager.close(&id);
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
    let default_root = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));

    tauri::Builder::default()
        .manage(store)
        .manage(FileRoot(Mutex::new(default_root)))
        .manage(TerminalManager::default())
        .invoke_handler(tauri::generate_handler![
            app_info,
            load_config,
            save_config,
            load_state,
            save_state,
            files_root,
            files_set_root,
            files_list,
            files_read,
            files_write,
            files_create_file,
            files_create_dir,
            files_rename,
            files_delete,
            term_shells,
            term_create,
            term_write,
            term_resize,
            term_close
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Sakai");
}
