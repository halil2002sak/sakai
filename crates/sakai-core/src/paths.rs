use std::env;
use std::fs;
use std::io;
use std::path::PathBuf;

/// Resolved data directories under the Sakai data root.
#[derive(Debug, Clone)]
pub struct DataPaths {
    pub root: PathBuf,
}

impl DataPaths {
    /// Resolve the data root: `SAKAI_HOME` if set, otherwise `~/.sakai`.
    pub fn from_env() -> Self {
        if let Ok(raw) = env::var("SAKAI_HOME") {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                return Self::at(PathBuf::from(trimmed));
            }
        }
        let home = env::var("USERPROFILE")
            .or_else(|_| env::var("HOME"))
            .map(PathBuf::from)
            .unwrap_or_else(|_| env::current_dir().unwrap_or_else(|_| PathBuf::from(".")));
        Self::at(home.join(".sakai"))
    }

    pub fn at(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    pub fn config_file(&self) -> PathBuf {
        self.root.join("config.json")
    }

    pub fn state_file(&self) -> PathBuf {
        self.root.join("state.json")
    }

    pub fn vault_file(&self) -> PathBuf {
        self.root.join("vault.json")
    }

    pub fn recordings_dir(&self) -> PathBuf {
        self.root.join("recordings")
    }

    pub fn logs_dir(&self) -> PathBuf {
        self.root.join("logs")
    }

    /// Create the standard directory tree if missing.
    pub fn ensure(&self) -> io::Result<()> {
        fs::create_dir_all(&self.root)?;
        fs::create_dir_all(self.recordings_dir())?;
        fs::create_dir_all(self.logs_dir())?;
        Ok(())
    }
}
