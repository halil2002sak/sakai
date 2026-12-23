//! Tauri desktop shell for Sakai v2.

mod browser;
mod capture;
mod terminal;

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use browser::BrowserManager;
use capture::{resolve_ffmpeg, CaptureManager, CaptureState};
use sakai_core::capture::{CaptureConfig, DeviceList};
use sakai_core::vault::{self, VaultData, VaultEntry};
use sakai_core::{files, paths::DataPaths, AppConfig, AppState};
use sakai_gateway::{stream_chat, ChatMessage, ChatRequest, ChatStreamEvent, GatewayError, ModelInfo, Pool};
use serde::Serialize;
use tauri::{Emitter, Manager};
use terminal::{ShellInfo, TerminalManager};

struct Store {
    paths: DataPaths,
    config: Mutex<AppConfig>,
    state: Mutex<AppState>,
}

struct FileRoot(Mutex<PathBuf>);

struct PoolsDir(PathBuf);

struct VaultSession {
    password: String,
    data: VaultData,
}

struct VaultManager {
    path: PathBuf,
    session: Mutex<Option<VaultSession>>,
}

impl VaultManager {
    fn new(path: PathBuf) -> Self {
        Self { path, session: Mutex::new(None) }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VaultStatus {
    exists: bool,
    unlocked: bool,
}

fn load_pool(dir: &Path) -> Result<Pool, GatewayError> {
    Pool::load(dir)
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

// ----- embedded browser -----

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn browser_create(
    app: tauri::AppHandle,
    manager: tauri::State<'_, BrowserManager>,
    id: String,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    manager.create(&app, &id, &url, x, y, width, height)
}

#[tauri::command]
async fn browser_set_bounds(
    manager: tauri::State<'_, BrowserManager>,
    id: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    manager.set_bounds(&id, x, y, width, height)
}

#[tauri::command]
async fn browser_visible(manager: tauri::State<'_, BrowserManager>, id: String, visible: bool) -> Result<(), String> {
    manager.set_visible(&id, visible)
}

#[tauri::command]
async fn browser_navigate(manager: tauri::State<'_, BrowserManager>, id: String, url: String) -> Result<(), String> {
    manager.navigate(&id, &url)
}

#[tauri::command]
async fn browser_eval(manager: tauri::State<'_, BrowserManager>, id: String, script: String) -> Result<(), String> {
    manager.eval(&id, &script)
}

#[tauri::command]
async fn browser_url(manager: tauri::State<'_, BrowserManager>, id: String) -> Result<String, String> {
    manager.current_url(&id)
}

#[tauri::command]
async fn browser_close(manager: tauri::State<'_, BrowserManager>, id: String) -> Result<(), String> {
    manager.close(&id);
    Ok(())
}

// ----- vault -----

#[tauri::command]
fn vault_status(manager: tauri::State<'_, VaultManager>) -> VaultStatus {
    let unlocked = manager.session.lock().map(|session| session.is_some()).unwrap_or(false);
    VaultStatus { exists: vault::exists(&manager.path), unlocked }
}

#[tauri::command]
async fn vault_setup(app: tauri::AppHandle, password: String) -> Result<Vec<VaultEntry>, String> {
    if password.trim().len() < 4 {
        return Err("master password must be at least 4 characters".into());
    }
    let manager = app.state::<VaultManager>();
    if vault::exists(&manager.path) {
        return Err("vault already exists".into());
    }
    let path = manager.path.clone();
    let data = VaultData { version: 1, entries: Vec::new() };
    let data_clone = data.clone();
    let password_clone = password.clone();
    tauri::async_runtime::spawn_blocking(move || vault::save(&path, &password_clone, &data_clone))
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    if let Ok(mut session) = app.state::<VaultManager>().session.lock() {
        *session = Some(VaultSession { password, data });
    }
    Ok(Vec::new())
}

#[tauri::command]
async fn vault_unlock(app: tauri::AppHandle, password: String) -> Result<Vec<VaultEntry>, String> {
    let path = app.state::<VaultManager>().path.clone();
    let password_clone = password.clone();
    let data = tauri::async_runtime::spawn_blocking(move || vault::load(&path, &password_clone))
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    let entries = data.entries.clone();
    if let Ok(mut session) = app.state::<VaultManager>().session.lock() {
        *session = Some(VaultSession { password, data });
    }
    Ok(entries)
}

#[tauri::command]
fn vault_lock(app: tauri::AppHandle) {
    if let Ok(mut session) = app.state::<VaultManager>().session.lock() {
        *session = None;
    }
}

#[tauri::command]
fn vault_entries(app: tauri::AppHandle) -> Result<Vec<VaultEntry>, String> {
    let manager = app.state::<VaultManager>();
    let session = manager.session.lock().map_err(|_| "vault lock poisoned".to_string())?;
    let session = session.as_ref().ok_or_else(|| "vault is locked".to_string())?;
    Ok(session.data.entries.clone())
}

#[tauri::command]
async fn vault_save_entries(app: tauri::AppHandle, entries: Vec<VaultEntry>) -> Result<(), String> {
    let (path, password, mut data) = {
        let manager = app.state::<VaultManager>();
        let session = manager.session.lock().map_err(|_| "vault lock poisoned".to_string())?;
        let session = session.as_ref().ok_or_else(|| "vault is locked".to_string())?;
        (manager.path.clone(), session.password.clone(), session.data.clone())
    };
    data.entries = entries;
    let data_clone = data.clone();
    tauri::async_runtime::spawn_blocking(move || vault::save(&path, &password, &data_clone))
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    if let Ok(mut session) = app.state::<VaultManager>().session.lock() {
        if let Some(current) = session.as_mut() {
            current.data = data;
        }
    }
    Ok(())
}

// ----- capture -----

#[tauri::command]
fn capture_state(manager: tauri::State<'_, CaptureManager>) -> CaptureState {
    manager.state()
}

#[tauri::command]
async fn capture_devices(manager: tauri::State<'_, CaptureManager>) -> Result<DeviceList, String> {
    manager.devices().await
}

#[tauri::command]
fn capture_start(
    app: tauri::AppHandle,
    manager: tauri::State<'_, CaptureManager>,
    config: CaptureConfig,
) -> Result<CaptureState, String> {
    manager.start(&app, config)
}

#[tauri::command]
fn capture_stop(app: tauri::AppHandle, manager: tauri::State<'_, CaptureManager>) -> Result<CaptureState, String> {
    manager.stop(&app)
}

// ----- chat gateway -----

#[tauri::command]
async fn chat_models(pools: tauri::State<'_, PoolsDir>) -> Result<Vec<ModelInfo>, String> {
    let pool = load_pool(&pools.0).map_err(|err| err.to_string())?;
    Ok(pool.model_list())
}

#[tauri::command]
async fn chat_stream(
    app: tauri::AppHandle,
    pools: tauri::State<'_, PoolsDir>,
    request_id: String,
    model_ref: String,
    messages: Vec<ChatMessage>,
    system: Option<String>,
) -> Result<(), String> {
    let pool = load_pool(&pools.0).map_err(|err| err.to_string())?;
    let app_handle = app.clone();
    let id = request_id.clone();
    tauri::async_runtime::spawn(async move {
        let emit = |kind: &str, text: Option<String>, error: Option<String>| {
            let _ = app_handle.emit(
                "chat:event",
                ChatStreamEvent {
                    request_id: id.clone(),
                    kind: kind.to_string(),
                    text,
                    error,
                },
            );
        };
        let result = stream_chat(
            &pool,
            ChatRequest {
                model_ref: &model_ref,
                messages: &messages,
                system: system.as_deref(),
            },
            |delta| emit("delta", Some(delta), None),
        )
        .await;
        match result {
            Ok(_) => emit("done", None, None),
            Err(err) => emit("error", None, Some(err.to_string())),
        }
    });
    Ok(())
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
    let mut pools_dir = std::env::var("SAKAI_POOLS")
        .map(PathBuf::from)
        .unwrap_or_else(|_| store.paths.root.join("pools"));
    if !pools_dir.join("providers.json").is_file() {
        let candidates = [
            default_root.join("pools"),
            std::env::current_exe()
                .ok()
                .and_then(|exe| exe.parent().map(|dir| dir.join("pools")))
                .unwrap_or_default(),
        ];
        if let Some(fallback) = candidates.into_iter().find(|dir| dir.join("providers.json").is_file()) {
            pools_dir = fallback;
        }
    }

    let recordings = store.paths.recordings_dir();
    let vault_manager = VaultManager::new(store.paths.vault_file());
    let capture_manager = CaptureManager::new(recordings, resolve_ffmpeg());

    tauri::Builder::default()
        .manage(store)
        .manage(vault_manager)
        .manage(FileRoot(Mutex::new(default_root)))
        .manage(PoolsDir(pools_dir))
        .manage(capture_manager)
        .manage(BrowserManager::default())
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
            term_close,
            chat_models,
            chat_stream,
            capture_state,
            capture_devices,
            capture_start,
            capture_stop,
            vault_status,
            vault_setup,
            vault_unlock,
            vault_lock,
            vault_entries,
            vault_save_entries,
            browser_create,
            browser_set_bounds,
            browser_visible,
            browser_navigate,
            browser_eval,
            browser_url,
            browser_close
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Sakai");
}
