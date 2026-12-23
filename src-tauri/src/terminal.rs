//! PTY terminal sessions for Sakai v2.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfo {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
struct TerminalData {
    id: String,
    data: String,
}

#[derive(Debug, Clone, Serialize)]
struct TerminalExit {
    id: String,
}

struct Session {
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Box<dyn Write + Send>>,
    child: Mutex<Box<dyn Child + Send + Sync>>,
}

#[derive(Default)]
pub struct TerminalManager {
    sessions: Arc<Mutex<HashMap<String, Arc<Session>>>>,
}

fn find_in_path(exe: &str) -> Option<PathBuf> {
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            let candidate = dir.join(exe);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn git_bash_path() -> Option<PathBuf> {
    [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ]
    .into_iter()
    .map(PathBuf::from)
    .find(|path| path.is_file())
}

pub fn shells() -> Vec<ShellInfo> {
    let mut items = Vec::new();
    if find_in_path("pwsh.exe").is_some() {
        items.push(ShellInfo { id: "pwsh".into(), name: "PowerShell 7".into() });
    }
    if find_in_path("powershell.exe").is_some() {
        items.push(ShellInfo { id: "powershell".into(), name: "Windows PowerShell".into() });
    }
    items.push(ShellInfo { id: "cmd".into(), name: "Command Prompt".into() });
    if git_bash_path().is_some() {
        items.push(ShellInfo { id: "bash".into(), name: "Git Bash".into() });
    }
    if find_in_path("wsl.exe").is_some() {
        items.push(ShellInfo { id: "wsl".into(), name: "WSL".into() });
    }
    items
}

fn command_for(shell: &str) -> CommandBuilder {
    match shell {
        "powershell" => {
            let mut cmd = CommandBuilder::new("powershell.exe");
            cmd.args(["-NoLogo", "-NoProfile", "-NoExit"]);
            cmd
        }
        "cmd" => CommandBuilder::new("cmd.exe"),
        "bash" => {
            let mut cmd = CommandBuilder::new(git_bash_path().unwrap_or_else(|| PathBuf::from("bash.exe")));
            cmd.args(["--login", "-i"]);
            cmd
        }
        "wsl" => CommandBuilder::new("wsl.exe"),
        _ => {
            let mut cmd = CommandBuilder::new("pwsh.exe");
            cmd.args(["-NoLogo", "-NoProfile", "-NoExit"]);
            cmd
        }
    }
}

impl TerminalManager {
    pub fn create(
        &self,
        app: &AppHandle,
        id: &str,
        shell: &str,
        cols: u16,
        rows: u16,
        cwd: Option<&Path>,
    ) -> Result<(), String> {
        let mut sessions = self.sessions.lock().map_err(|_| "terminal lock poisoned".to_string())?;
        if sessions.contains_key(id) {
            return Ok(());
        }
        let size = PtySize { rows: rows.max(5), cols: cols.max(20), pixel_width: 0, pixel_height: 0 };
        let pair = native_pty_system().openpty(size).map_err(|e| e.to_string())?;
        let mut cmd = command_for(shell);
        if let Some(dir) = cwd.filter(|dir| dir.is_dir()) {
            cmd.cwd(dir);
        }
        cmd.env("TERM", "xterm-256color");
        let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
        drop(pair.slave);
        let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
        let session = Arc::new(Session {
            master: Mutex::new(pair.master),
            writer: Mutex::new(writer),
            child: Mutex::new(child),
        });
        sessions.insert(id.to_string(), Arc::clone(&session));
        drop(sessions);

        let app_handle = app.clone();
        let session_id = id.to_string();
        let sessions_ref = Arc::clone(&self.sessions);
        std::thread::spawn(move || {
            let mut reader = reader;
            let mut buffer = [0u8; 8192];
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(count) => {
                        let data = String::from_utf8_lossy(&buffer[..count]).to_string();
                        let _ = app_handle.emit("terminal:data", TerminalData { id: session_id.clone(), data });
                    }
                    Err(_) => break,
                }
            }
            if let Ok(mut map) = sessions_ref.lock() {
                map.remove(&session_id);
            }
            let _ = app_handle.emit("terminal:exit", TerminalExit { id: session_id });
        });
        Ok(())
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let session = {
            let sessions = self.sessions.lock().map_err(|_| "terminal lock poisoned".to_string())?;
            sessions.get(id).cloned()
        };
        let Some(session) = session else { return Ok(()) };
        let mut writer = session.writer.lock().map_err(|_| "terminal writer lock".to_string())?;
        writer.write_all(data.as_bytes()).map_err(|e| e.to_string())
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let session = {
            let sessions = self.sessions.lock().map_err(|_| "terminal lock poisoned".to_string())?;
            sessions.get(id).cloned()
        };
        let Some(session) = session else { return Ok(()) };
        let master = session.master.lock().map_err(|_| "terminal master lock".to_string())?;
        master
            .resize(PtySize { rows: rows.max(5), cols: cols.max(20), pixel_width: 0, pixel_height: 0 })
            .map_err(|e| e.to_string())
    }

    pub fn close(&self, id: &str) {
        let session = self.sessions.lock().ok().and_then(|mut map| map.remove(id));
        if let Some(session) = session {
            if let Ok(mut child) = session.child.lock() {
                let _ = child.kill();
            }
        }
    }

    pub fn close_all(&self) {
        if let Ok(mut map) = self.sessions.lock() {
            for (_, session) in map.drain() {
                if let Ok(mut child) = session.child.lock() {
                    let _ = child.kill();
                }
            }
        }
    }
}

impl Drop for TerminalManager {
    fn drop(&mut self) {
        self.close_all();
    }
}
