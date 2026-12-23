//! Capture manager: FFmpeg sidecar lifecycle for recording and live streaming.

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use sakai_core::capture::{build_args, parse_devices, CaptureConfig, CaptureMode, DeviceList};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureState {
    pub active: bool,
    pub mode: Option<CaptureMode>,
    pub started_at: u64,
    pub file: String,
    pub error: String,
    pub dir: String,
}

struct Running {
    pid: u32,
    stdin: Option<ChildStdin>,
    intentional: Arc<AtomicBool>,
}

pub struct CaptureManager {
    ffmpeg: String,
    dir: PathBuf,
    state: Arc<Mutex<CaptureState>>,
    running: Arc<Mutex<Option<Running>>>,
}

fn emit(app: &AppHandle, state: &CaptureState) {
    let _ = app.emit("capture:state", state.clone());
}

impl CaptureManager {
    pub fn new(dir: PathBuf, ffmpeg: String) -> Self {
        Self {
            ffmpeg,
            state: Arc::new(Mutex::new(CaptureState {
                active: false,
                mode: None,
                started_at: 0,
                file: String::new(),
                error: String::new(),
                dir: dir.display().to_string(),
            })),
            dir,
            running: Arc::new(Mutex::new(None)),
        }
    }

    pub fn state(&self) -> CaptureState {
        self.state.lock().map(|state| state.clone()).unwrap_or(CaptureState {
            active: false,
            mode: None,
            started_at: 0,
            file: String::new(),
            error: "capture state unavailable".into(),
            dir: self.dir.display().to_string(),
        })
    }

    pub async fn devices(&self) -> Result<DeviceList, String> {
        let output = tokio::process::Command::new(&self.ffmpeg)
            .args(["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"])
            .output()
            .await
            .map_err(|err| format!("ffmpeg not found: {err}"))?;
        let text = format!(
            "{}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        Ok(parse_devices(&text))
    }

    pub fn start(&self, app: &AppHandle, cfg: CaptureConfig) -> Result<CaptureState, String> {
        {
            let slot = self.running.lock().map_err(|_| "capture lock poisoned".to_string())?;
            if slot.is_some() {
                return Err("a capture is already running".into());
            }
        }
        let mode = cfg.mode.unwrap_or(CaptureMode::Record);
        std::fs::create_dir_all(&self.dir).map_err(|err| err.to_string())?;
        let timestamp = chrono::Local::now().format("%Y%m%d-%H%M%S").to_string();
        let plan = build_args(&cfg, &self.dir, &timestamp)?;

        let mut command = Command::new(&self.ffmpeg);
        command
            .args(&plan.args)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let mut child = command.spawn().map_err(|err| format!("failed to start ffmpeg: {err}"))?;
        let stdin = child.stdin.take();
        let stderr = child.stderr.take();
        let pid = child.id();
        let intentional = Arc::new(AtomicBool::new(false));
        let log: Arc<Mutex<VecDeque<String>>> = Arc::new(Mutex::new(VecDeque::new()));

        if let Some(stderr) = stderr {
            let log = Arc::clone(&log);
            thread::spawn(move || {
                let reader = BufReader::new(stderr);
                for line in reader.lines().map_while(Result::ok) {
                    if let Ok(mut entries) = log.lock() {
                        while entries.len() >= 40 {
                            entries.pop_front();
                        }
                        entries.push_back(line);
                    }
                }
            });
        }

        let started_at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
        let initial = CaptureState {
            active: true,
            mode: Some(mode),
            started_at,
            file: plan.file.clone(),
            error: String::new(),
            dir: self.dir.display().to_string(),
        };
        if let Ok(mut guard) = self.state.lock() {
            *guard = initial.clone();
        }
        if let Ok(mut slot) = self.running.lock() {
            *slot = Some(Running {
                pid,
                stdin,
                intentional: Arc::clone(&intentional),
            });
        }
        emit(app, &initial);

        let app_handle = app.clone();
        let state_ref = Arc::clone(&self.state);
        let running_ref = Arc::clone(&self.running);
        let fallback = initial.clone();
        thread::spawn(move || {
            let status = child.wait();
            let stopped = intentional.load(Ordering::SeqCst);
            if let Ok(mut slot) = running_ref.lock() {
                *slot = None;
            }
            let mut next = state_ref.lock().map(|state| state.clone()).unwrap_or_else(|_| fallback.clone());
            if next.active {
                next.active = false;
                if !stopped && !status.map(|code| code.success()).unwrap_or(false) {
                    let tail = log
                        .lock()
                        .map(|entries| entries.iter().rev().take(3).cloned().collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join(" | "))
                        .unwrap_or_default();
                    next.error = if tail.is_empty() { "ffmpeg exited with an error".into() } else { tail };
                }
            }
            if let Ok(mut guard) = state_ref.lock() {
                *guard = next.clone();
            }
            emit(&app_handle, &next);
        });
        Ok(initial)
    }

    pub fn stop(&self, app: &AppHandle) -> Result<CaptureState, String> {
        let (stdin, pid) = {
            let mut slot = self.running.lock().map_err(|_| "capture lock poisoned".to_string())?;
            let Some(running) = slot.as_mut() else { return Ok(self.state()) };
            running.intentional.store(true, Ordering::SeqCst);
            (running.stdin.take(), running.pid)
        };
        if let Some(mut stdin) = stdin {
            let _ = stdin.write_all(b"q\n");
        }
        let app_handle = app.clone();
        let state_ref = Arc::clone(&self.state);
        thread::spawn(move || {
            thread::sleep(Duration::from_secs(4));
            let still_active = state_ref.lock().map(|state| state.active).unwrap_or(false);
            if still_active {
                #[cfg(windows)]
                {
                    let _ = Command::new("taskkill")
                        .args(["/PID", &pid.to_string(), "/T", "/F"])
                        .output();
                }
                #[cfg(not(windows))]
                {
                    let _ = Command::new("kill").args(["-9", &pid.to_string()]).output();
                }
                if let Ok(mut guard) = state_ref.lock() {
                    guard.active = false;
                    emit(&app_handle, &guard);
                }
            }
        });
        Ok(self.state())
    }
}

pub fn resolve_ffmpeg() -> String {
    if let Ok(path) = std::env::var("SAKAI_FFMPEG") {
        if Path::new(&path).is_file() {
            return path;
        }
    }
    let candidates = [
        std::env::current_dir().ok().map(|dir| dir.join("build/runtime/ffmpeg.exe")),
        std::env::current_exe().ok().and_then(|exe| exe.parent().map(|dir| dir.join("runtime/ffmpeg.exe"))),
    ];
    for candidate in candidates.into_iter().flatten() {
        if candidate.is_file() {
            return candidate.display().to_string();
        }
    }
    "ffmpeg".into()
}
